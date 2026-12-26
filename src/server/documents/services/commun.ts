// Outils communs des services de documents. Aucun droit n'est défini ici : voir
// `../droits.ts`.
import type { Prisma } from "@/generated/prisma/client";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { exigerVisible } from "@/server/projet/droits";
import { chargerProfil, listerProfils, type Profil } from "@/server/projet/profil";
import { AccesRefuseError } from "@/server/erreurs";

import type { EvenementDocument } from "../constantes";
import { CHAMPS_DROITS_DOCUMENT, peutVoirDocument } from "../droits";

export type Tx = Prisma.TransactionClient;

export const MESSAGES_DOCUMENT = {
  INTROUVABLE: "Document introuvable.",
  DOSSIER_INTROUVABLE: "Dossier introuvable.",
  CIBLE_INTROUVABLE: "Élément à lier introuvable.",
  VERSION_INTROUVABLE: "Cette version est introuvable.",
  VERSION_COURANTE: "Cette version est déjà la version courante.",
  COMPTE_INVALIDE: "Un des comptes choisis n’existe pas ou n’est plus actif.",
  ACCES_HORS_RESTREINT:
    "Les personnes désignées ne concernent que la visibilité «\u00A0Personnes désignées\u00A0».",
  VISIBILITE_IMPOSSIBLE: "Cette visibilité n’est pas possible dans cet espace.",
  VISIBILITE_A_CHOISIR: "Choisissez la visibilité du document dans son nouvel espace.",
  VISIBILITE_SANS_DEPLACEMENT:
    "La visibilité ne se change ici qu’avec un changement d’espace.",
} as const;

export const CHAMPS_DOCUMENT = {
  id: true,
  titre: true,
  dossierId: true,
  ...CHAMPS_DROITS_DOCUMENT,
} as const;

/** Document visible du compte, relu en base ; sinon « introuvable », qu'il existe ou non. */
export async function exigerDocument(
  client: Pick<Tx, "document">,
  profil: Profil,
  id: string,
) {
  const document = await client.document.findUnique({ where: { id }, select: CHAMPS_DOCUMENT });
  return exigerVisible(
    document,
    (d) => peutVoirDocument(profil, d),
    MESSAGES_DOCUMENT.INTROUVABLE,
  );
}

/** Profil relu dans la transaction : un envoi long ne garde pas des droits périmés. */
export async function relireProfil(tx: Tx, id: string): Promise<Profil> {
  const profil = await chargerProfil(id, tx);
  if (!profil?.actif) throw new AccesRefuseError();
  return profil;
}

/** Les comptes cibles doivent exister et être actifs. */
export async function exigerComptesActifs(
  client: Pick<Tx, "compteComite">,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const trouves = await listerProfils({ ids, client });
  if (trouves.length !== ids.length) {
    throw new ErreurMetier(MESSAGES_DOCUMENT.COMPTE_INVALIDE, "acces");
  }
}

/** Ligne du journal d'un document, écrite dans la transaction de l'opération. */
export async function consigner(
  client: Pick<Tx, "journalDocument">,
  document: { id: string; titre: string; commission: string | null },
  evenement: EvenementDocument,
  acteurId: string,
  details?: string,
): Promise<void> {
  const { id: documentId, titre, commission } = document;
  await client.journalDocument.create({
    data: { documentId, titre, commission, evenement, acteurId, details },
  });
}
