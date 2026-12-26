// Décisions du comité. Ce module ne vérifie AUCUNE session : l'appelant doit
// l'avoir fait. Ne jamais y ajouter "use server".
import { z } from "zod";

import { db } from "@/server/db";
import { ErreurMetier, executerAction } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import type { Resultat } from "@/server/types";
import type { StatutPaiement } from "@/server/validation/constantes";

import { encaisseEnLigne, obtenirEnLigne } from ".";
import { appliquerEtat, consignerIndisponibilite, MOTIF_ECHEC } from "./rapprochement";
import {
  annuler,
  type CleCible,
  enregistrerEchec,
  PAIEMENT_INTROUVABLE,
  refuserPaiement,
  validerPaiement,
} from "./transitions";
import type { EtatTransaction } from "./types";

export const PAIEMENT_PLUS_EN_ATTENTE =
  "Ce paiement n’est plus en attente d’une réponse du prestataire. Actualisez la page pour voir son état.";
export const CONSULTATION_IMPOSSIBLE =
  "Ce mode de paiement ne permet pas d’interroger le prestataire. Vérifiez le relevé des encaissements.";
export const PRESTATAIRE_NON_CONFIGURE =
  "Le prestataire de paiement n’est pas configuré\u00A0: son état ne peut pas être consulté.";
export const PRESTATAIRE_INJOIGNABLE =
  "Le prestataire de paiement ne répond pas. Réessayez dans quelques minutes.";

const acteur = z.string().trim().min(1);
const motif = z
  .string()
  .trim()
  .max(500, { error: "Saisissez au plus 500 caractères." })
  .optional()
  .transform((texte) => texte || undefined);
const decisionSchema = z.object({ paiementId: z.string().min(1), acteur, motif });
const annulationSchema = z.object({
  reference: z.string().trim().toUpperCase().min(1),
  acteur,
  motif,
});

/** Valide tout paiement A_VERIFIER, qu'il soit déclaré ou venu d'un prestataire. */
export async function validerPaiementDeclare(
  paiementId: string,
  acteur: string,
): Promise<Resultat<{ reference: string }>> {
  return executerAction(
    "validerPaiementDeclare",
    decisionSchema,
    { paiementId, acteur },
    (d) => validerPaiement(d.paiementId, d.acteur),
  );
}

/** Le motif est visible du payeur dans le suivi de son inscription. */
export async function refuserPaiementDeclare(
  paiementId: string,
  acteur: string,
  motif?: string,
): Promise<Resultat<{ reference: string }>> {
  return executerAction(
    "refuserPaiementDeclare",
    decisionSchema,
    { paiementId, acteur, motif },
    (d) => refuserPaiement(d.paiementId, d.acteur, d.motif),
  );
}

async function reverifier(
  paiementId: string,
  acteur: string,
): Promise<{ reference: string; statut: StatutPaiement }> {
  const paiement = await db.paiement.findUnique({
    where: { id: paiementId },
    include: {
      dossier: { select: { reference: true } },
      inscriptionClub: { select: { reference: true } },
    },
  });
  const reference = paiement?.dossier?.reference ?? paiement?.inscriptionClub?.reference;
  if (!paiement || !reference) throw new ErreurMetier(PAIEMENT_INTROUVABLE);
  if (paiement.statut !== "INITIE") throw new ErreurMetier(PAIEMENT_PLUS_EN_ATTENTE);
  if (!encaisseEnLigne(paiement.prestataire)) throw new ErreurMetier(CONSULTATION_IMPOSSIBLE);
  const prestataire = obtenirEnLigne(paiement.prestataire);
  if (!prestataire) throw new ErreurMetier(PRESTATAIRE_NON_CONFIGURE);

  const consigner = (suite: string) =>
    journaliser({
      acteur,
      action: "PAIEMENT_REVERIFIE",
      cible: reference,
      details: `paiement ${paiementId}\u00A0: ${suite}`,
    });

  let etat: EtatTransaction;
  try {
    etat = await prestataire.consulter(paiement.transactionId);
  } catch (erreur) {
    consignerIndisponibilite(reference, erreur);
    await consigner("prestataire injoignable");
    throw new ErreurMetier(PRESTATAIRE_INJOIGNABLE);
  }

  // Les transitions sont conditionnelles : des appels concurrents n'agissent qu'une fois.
  await appliquerEtat(paiement.id, acteur, etat);
  if (etat.etat === "EXPIREE") {
    await enregistrerEchec(paiement.id, acteur, MOTIF_ECHEC.EXPIRE);
  }
  const { statut } = await db.paiement.findUniqueOrThrow({ where: { id: paiementId } });
  await consigner(`état lu ${etat.etat}, paiement ${statut}`);
  return { reference, statut };
}

/**
 * Relit auprès du prestataire un paiement resté INITIE (notification perdue).
 * `acteur` : identifiant du compte du comité.
 */
export async function reverifierPaiement(
  paiementId: string,
  acteur: string,
): Promise<Resultat<{ reference: string; statut: StatutPaiement }>> {
  return executerAction(
    "reverifierPaiement",
    decisionSchema,
    { paiementId, acteur },
    (d) => reverifier(d.paiementId, d.acteur),
  );
}

async function trouverCle(reference: string): Promise<CleCible> {
  const requete = { where: { reference }, select: { id: true } };
  if (reference.startsWith("DAL-")) {
    const dossier = await db.dossierInscription.findUnique(requete);
    if (dossier) return { genre: "dossier", id: dossier.id };
  } else if (reference.startsWith("CLB-")) {
    const club = await db.inscriptionClub.findUnique(requete);
    if (club) return { genre: "club", id: club.id };
  }
  throw new ErreurMetier("Aucune inscription ne correspond à cette référence.");
}

/** Annule un dossier (`DAL-`) ou une inscription de club (`CLB-`) non payé. */
export async function annulerInscription(
  reference: string,
  acteur: string,
  motif?: string,
): Promise<Resultat<{ reference: string }>> {
  return executerAction(
    "annulerInscription",
    annulationSchema,
    { reference, acteur, motif },
    async (d) => annuler(await trouverCle(d.reference), d.acteur, d.motif),
  );
}
