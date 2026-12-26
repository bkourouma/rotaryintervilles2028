// Montants et statuts sont figés au lancement : un rappel de paiement est revérifié juste
// avant de partir.
import { db } from "@/server/db";

import type { VariablesDestinataire } from "../types";
import type { ContenuCampagne } from "./rendu";

const MONTANT_DU = /\{\{\s*montantDu\s*\}\}/;

/**
 * Vrai si le message réclame un montant et que le dossier ou le club de la ligne n'est plus
 * en attente de paiement (ou a disparu).
 */
export async function paiementPlusAttendu(
  { objet, corps }: ContenuCampagne,
  variables: unknown,
): Promise<boolean> {
  if (!MONTANT_DU.test(`${objet ?? ""}\n${corps}`)) return false;
  const { reference } = variables as VariablesDestinataire;
  if (!reference) return false;
  const requete = { where: { reference }, select: { statut: true } } as const;
  const inscription =
    (await db.dossierInscription.findUnique(requete)) ??
    (await db.inscriptionClub.findUnique(requete));
  return inscription?.statut !== "EN_ATTENTE_PAIEMENT";
}
