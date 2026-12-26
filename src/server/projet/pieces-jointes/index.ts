// Pièces jointes d'une activité, d'un compte rendu ou d'une dépense. Les droits sont ceux
// du parent, toujours relu en base ; les fichiers passent par `../stockage`.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { journaliser } from "@/server/journal";

import { historiser, MESSAGES_ACTIVITE } from "../activites/commun";
import { annulerApprobations } from "../budget/approbations";
import { DEPENSE_INTROUVABLE } from "../budget/lectures";
import { ACTION_DEPENSE_MODIFIEE } from "../budget/modifications";
import {
  CHAMPS_DROITS_ACTIVITE,
  CHAMPS_DROITS_COMPTE_RENDU,
  CHAMPS_DROITS_DEPENSE,
  CHAMPS_DROITS_PIECE,
  exiger,
  exigerVisible,
  peutJoindrePiece,
  peutSupprimerPieceJointe,
  peutVoirActivite,
  peutVoirCompteRendu,
  peutVoirDepense,
  peutVoirPieceJointe,
  type ParentPieceDroits,
} from "../droits";
import { chargerProfil, type Profil } from "../profil";
import { MESSAGES_COMPTE_RENDU } from "../reunions/commun";
import { avecFichier, TAILLE_MAX_PIECE_JOINTE } from "../stockage";
import type { ParentPiece } from "../validation/pieces-jointes";

type Tx = Prisma.TransactionClient;

export const MESSAGES_PIECE = {
  INTROUVABLE: "Pièce jointe introuvable.",
  DEPENSE_VERROUILLEE:
    "Cette dépense est validée\u00A0: ses justificatifs ne peuvent plus être modifiés.",
  DEPENSE_ANNULEE:
    "Cette dépense est annulée\u00A0: ses justificatifs ne peuvent plus être modifiés.",
} as const;

/** Refus « introuvable » d'un parent : absent ou invisible, sans distinction. */
export const PARENTS_INTROUVABLES: readonly string[] = [
  MESSAGES_ACTIVITE.INTROUVABLE,
  MESSAGES_COMPTE_RENDU.INTROUVABLE,
  DEPENSE_INTROUVABLE,
];

export interface PieceVue {
  id: string;
  nomOrigine: string;
  typeMime: string;
  tailleOctets: number;
  auteur: { id: string; nom: string };
  createdAt: Date;
  peutSupprimer: boolean;
}

/** Ce que les règles lisent du parent, s'il existe et que le compte le voit. */
async function parentVisible(
  tx: Tx,
  profil: Profil,
  { type, id }: ParentPiece,
): Promise<ParentPieceDroits> {
  const where = { id };
  switch (type) {
    case "activite":
      return {
        activite: exigerVisible(
          await tx.activite.findUnique({ where, select: CHAMPS_DROITS_ACTIVITE }),
          (activite) => peutVoirActivite(profil, activite),
          MESSAGES_ACTIVITE.INTROUVABLE,
        ),
      };
    case "compteRendu":
      return {
        compteRendu: exigerVisible(
          await tx.compteRendu.findUnique({ where, select: CHAMPS_DROITS_COMPTE_RENDU }),
          (compteRendu) => peutVoirCompteRendu(profil, compteRendu),
          MESSAGES_COMPTE_RENDU.INTROUVABLE,
        ),
      };
    case "depense":
      return {
        depense: exigerVisible(
          await tx.depense.findUnique({ where, select: CHAMPS_DROITS_DEPENSE }),
          (depense) => peutVoirDepense(profil, depense),
          DEPENSE_INTROUVABLE,
        ),
      };
  }
}

/** Dit pourquoi c'est refusé quand la cause est l'état de l'objet. */
function exigerDroit(autorise: boolean, { compteRendu, depense }: ParentPieceDroits): void {
  let message: string | undefined;
  if (compteRendu?.statut === "VALIDE") message = MESSAGES_COMPTE_RENDU.VERROUILLE;
  if (depense?.valideeParId) message = MESSAGES_PIECE.DEPENSE_VERROUILLEE;
  if (depense?.annuleeLe) message = MESSAGES_PIECE.DEPENSE_ANNULEE;
  exiger(autorise, message);
}

/** Profil relu (compte peut-être désactivé depuis), parent visible et ajout permis. */
async function exigerAjout(tx: Tx, compteId: string, parent: ParentPiece) {
  const profil = await chargerProfil(compteId, tx);
  if (!profil?.actif) throw new AccesRefuseError();
  const droits = await parentVisible(tx, profil, parent);
  exigerDroit(peutJoindrePiece(profil, droits), droits);
  return droits;
}

/** À appeler avant de lire le corps de la requête. */
export async function verifierAjout(compteId: string, parent: ParentPiece): Promise<void> {
  await db.$transaction((tx) => exigerAjout(tx, compteId, parent));
}

/**
 * Trace un ajout ou un retrait sur le parent. Pour une dépense, le compte devient un
 * modificateur : il ne pourra plus la valider. Les approbations en cours sont annulées.
 */
async function tracerSurParent(
  tx: Tx,
  compteId: string,
  { type, id }: ParentPiece,
  { depense }: ParentPieceDroits,
  nom: { avant: string | null; apres: string | null },
): Promise<void> {
  if (type === "activite") {
    await historiser(tx, id, compteId, [{ champ: "piecesJointes", ...nom }]);
  }
  if (type === "depense" && depense) {
    await tx.depense.update({ where: { id }, data: { modifieeParId: compteId } });
    await journaliser(
      {
        acteur: compteId,
        action: ACTION_DEPENSE_MODIFIEE,
        cible: id,
        details: `commission\u00A0: ${depense.ligne.commission}`,
      },
      tx,
    );
    await annulerApprobations(tx, id, compteId, depense.ligne.commission);
  }
}

/**
 * Contrôle et écrit le fichier, puis l'enregistre ; les droits sont revérifiés dans la
 * transaction. Si elle échoue, le fichier est effacé. Appeler `verifierAjout` avant.
 */
export function ajouterPiece(
  compteId: string,
  parent: ParentPiece,
  recu: { nom: string; contenu: Uint8Array },
): Promise<{ id: string }> {
  return avecFichier(
    { ...recu, tailleMax: TAILLE_MAX_PIECE_JOINTE },
    ({ nomStockage, nomOrigine, typeMime, tailleOctets }) =>
      db.$transaction(async (tx) => {
        const droits = await exigerAjout(tx, compteId, parent);
        const { id } = await tx.pieceJointe.create({
          data: {
            [`${parent.type}Id`]: parent.id,
            nomStockage,
            nomOrigine,
            typeMime,
            tailleOctets,
            auteurId: compteId,
          } as Prisma.PieceJointeUncheckedCreateInput,
          select: { id: true },
        });
        await journaliser(
          {
            acteur: compteId,
            action: "PIECE_JOINTE_AJOUTEE",
            cible: id,
            details: `${parent.type}\u00A0: ${parent.id}`,
          },
          tx,
        );
        await tracerSurParent(tx, compteId, parent, droits, { avant: null, apres: nomOrigine });
        return { id };
      }),
  );
}

/** Du plus ancien au plus récent, sans les pièces retirées ni celles hors de ses droits. */
export async function listerPieces(
  parent: ParentPiece,
  profil: Profil,
): Promise<{ pieces: PieceVue[]; peutJoindre: boolean }> {
  const droits = await db.$transaction((tx) => parentVisible(tx, profil, parent));
  const lignes = await db.pieceJointe.findMany({
    where: { [`${parent.type}Id`]: parent.id, supprimeeLe: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    // Jamais `nomStockage`.
    select: {
      id: true,
      nomOrigine: true,
      typeMime: true,
      tailleOctets: true,
      auteurId: true,
      auteur: { select: { id: true, nom: true } },
      createdAt: true,
    },
  });
  return {
    peutJoindre: peutJoindrePiece(profil, droits),
    pieces: lignes.flatMap(({ auteurId, ...piece }) => {
      const objet = { ...droits, auteurId, supprimeeLe: null };
      if (!peutVoirPieceJointe(profil, objet)) return [];
      return [{ ...piece, peutSupprimer: peutSupprimerPieceJointe(profil, objet) }];
    }),
  };
}

/** La pièce à télécharger, droits relus, ou `null` (absente, retirée ou interdite). */
export async function pieceTelechargeable(profil: Profil, id: string) {
  const piece = await db.pieceJointe.findUnique({
    where: { id },
    select: { nomStockage: true, nomOrigine: true, typeMime: true, ...CHAMPS_DROITS_PIECE },
  });
  return piece && peutVoirPieceJointe(profil, piece) ? piece : null;
}

/** Suppression réversible : la ligne est masquée, le fichier reste sur le disque. */
export function supprimerPiece(id: string, profil: Profil): Promise<object> {
  return db.$transaction(async (tx) => {
    const piece = exigerVisible(
      await tx.pieceJointe.findUnique({
        where: { id },
        select: {
          ...CHAMPS_DROITS_PIECE,
          nomOrigine: true,
          activiteId: true,
          compteRenduId: true,
          depenseId: true,
        },
      }),
      (trouvee) => peutVoirPieceJointe(profil, trouvee),
      MESSAGES_PIECE.INTROUVABLE,
    );
    exigerDroit(peutSupprimerPieceJointe(profil, piece), piece);
    const { activiteId, compteRenduId, depenseId } = piece;
    const parent: ParentPiece = activiteId
      ? { type: "activite", id: activiteId }
      : compteRenduId
        ? { type: "compteRendu", id: compteRenduId }
        : { type: "depense", id: depenseId as string };

    await tx.pieceJointe.update({
      where: { id },
      data: { supprimeeLe: new Date(), supprimeeParId: profil.id },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "PIECE_JOINTE_SUPPRIMEE",
        cible: id,
        details: `${parent.type}\u00A0: ${parent.id}`,
      },
      tx,
    );
    await tracerSurParent(tx, profil.id, parent, piece, {
      avant: piece.nomOrigine,
      apres: null,
    });
    return {};
  });
}
