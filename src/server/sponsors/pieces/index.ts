// Justificatifs des versements et preuves des contreparties : pièces propres au module,
// jamais dans la bibliothèque de documents. Les fichiers passent par le stockage du module
// projet. Le compte et le parent sont relus dans la transaction qui écrit.
//
// Le journal ne porte ni nom de fichier (il peut nommer l'entreprise) ni montant.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";
import { avecFichier, TAILLE_MAX_PIECE_JOINTE } from "@/server/projet/stockage";

import { MESSAGES_CONTREPARTIE } from "../contreparties";
import {
  CHAMPS_DROITS_PIECE_SPONSOR,
  CHAMPS_DROITS_VERSEMENT,
  peutGererSponsors,
  peutJoindrePieceSponsor,
  peutRetirerPieceSponsor,
  peutVoirPieceSponsor,
  peutVoirSponsors,
  versProfilSponsoring,
  type ParentPieceSponsorDroits,
  type ProfilSponsoring,
} from "../droits";
import {
  ACTION_JUSTIFICATIF_AJOUTE,
  ACTION_JUSTIFICATIF_RETIRE,
  exigerOuvert,
  MESSAGES_VERSEMENT,
} from "../engagements";
import type { ParentPieceSponsor } from "../validation/pieces";

type Tx = Prisma.TransactionClient;

export const PIECE_INTROUVABLE = "Pièce introuvable.";

/** Compte relu : il a pu être désactivé ou perdre son habilitation entre-temps. */
async function exigerGestion(tx: Tx, compteId: string): Promise<ProfilSponsoring> {
  const profil = await chargerProfil(compteId, tx);
  if (!profil?.actif) throw new AccesRefuseError();
  const relu = versProfilSponsoring(profil);
  exiger(peutGererSponsors(relu));
  return relu;
}

async function lireParent(
  tx: Tx,
  { type, id }: ParentPieceSponsor,
): Promise<ParentPieceSponsorDroits> {
  const where = { id };
  if (type === "versement") {
    const versement = await tx.versementSponsor.findUnique({
      where,
      select: CHAMPS_DROITS_VERSEMENT,
    });
    if (!versement) throw new ErreurMetier(MESSAGES_VERSEMENT.INTROUVABLE);
    return { versement };
  }
  const contrepartie = await tx.contrepartieSponsor.findUnique({ where, select: { id: true } });
  if (!contrepartie) throw new ErreurMetier(MESSAGES_CONTREPARTIE.INTROUVABLE);
  return { contrepartie };
}

async function exigerAjout(tx: Tx, compteId: string, parent: ParentPieceSponsor) {
  const profil = await exigerGestion(tx, compteId);
  const droits = await lireParent(tx, parent);
  if (droits.versement) exigerOuvert(droits.versement);
  exiger(peutJoindrePieceSponsor(profil, droits));
}

/** À appeler avant de lire le corps de la requête. */
export async function verifierAjout(compteId: string, parent: ParentPieceSponsor): Promise<void> {
  await db.$transaction((tx) => exigerAjout(tx, compteId, parent));
}

/**
 * Trace un ajout ou un retrait sur le parent. Sur un versement, le compte devient un
 * modificateur : cette trace l'empêche de valider la réception, même si un autre compte la
 * modifie ensuite.
 */
async function tracer(
  tx: Tx,
  compteId: string,
  { type, id }: ParentPieceSponsor,
  pieceId: string,
  sens: "AJOUT" | "RETRAIT",
): Promise<void> {
  const ajout = sens === "AJOUT";
  let action = ajout ? "SPONSOR_PREUVE_AJOUTEE" : "SPONSOR_PREUVE_RETIREE";
  if (type === "versement") {
    action = ajout ? ACTION_JUSTIFICATIF_AJOUTE : ACTION_JUSTIFICATIF_RETIRE;
    await tx.versementSponsor.update({ where: { id }, data: { recuModifieParId: compteId } });
  }
  await journaliser(
    { acteur: compteId, action, cible: id, details: `pièce\u00A0: ${pieceId}` },
    tx,
  );
}

/**
 * Contrôle et écrit le fichier, puis l'enregistre ; les droits sont revérifiés dans la
 * transaction. Si elle échoue, le fichier est effacé. Appeler `verifierAjout` avant.
 */
export function ajouterPiece(
  compteId: string,
  parent: ParentPieceSponsor,
  recu: { nom: string; contenu: Uint8Array },
): Promise<{ id: string }> {
  return avecFichier(
    { ...recu, tailleMax: TAILLE_MAX_PIECE_JOINTE },
    ({ nomStockage, nomOrigine, typeMime, tailleOctets }) =>
      db.$transaction(async (tx) => {
        await exigerAjout(tx, compteId, parent);
        const { id } = await tx.pieceSponsor.create({
          data: {
            ...(parent.type === "versement"
              ? { versementId: parent.id }
              : { contrepartieId: parent.id }),
            nomStockage,
            nomOrigine,
            typeMime,
            tailleOctets,
            auteurId: compteId,
          },
          select: { id: true },
        });
        await tracer(tx, compteId, parent, id, "AJOUT");
        return { id };
      }),
  );
}

/** La pièce à télécharger, ou `null` (absente ou retirée). */
export async function pieceTelechargeable(profil: ProfilSponsoring, id: string) {
  exiger(peutVoirSponsors(profil));
  const piece = await db.pieceSponsor.findUnique({
    where: { id },
    select: { nomStockage: true, nomOrigine: true, typeMime: true, retireeLe: true },
  });
  return piece && peutVoirPieceSponsor(profil, piece) ? piece : null;
}

/** Retrait réversible en base : la ligne est marquée, le fichier reste sur le disque. */
export function retirerPiece(id: string, { id: compteId }: ProfilSponsoring): Promise<object> {
  return db.$transaction(async (tx) => {
    const profil = await exigerGestion(tx, compteId);
    const piece = await tx.pieceSponsor.findUnique({
      where: { id },
      select: { ...CHAMPS_DROITS_PIECE_SPONSOR, versementId: true, contrepartieId: true },
    });
    if (!piece || !peutVoirPieceSponsor(profil, piece)) {
      throw new ErreurMetier(PIECE_INTROUVABLE, "pieceId");
    }
    if (piece.versement) exigerOuvert(piece.versement);
    exiger(peutRetirerPieceSponsor(profil, piece));
    await tx.pieceSponsor.update({
      where: { id },
      data: { retireeLe: new Date(), retireeParId: compteId },
    });
    const parent: ParentPieceSponsor = piece.versementId
      ? { type: "versement", id: piece.versementId }
      : { type: "contrepartie", id: piece.contrepartieId as string };
    await tracer(tx, compteId, parent, id, "RETRAIT");
    return {};
  });
}
