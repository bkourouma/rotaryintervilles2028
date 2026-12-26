// Parcours du payeur : démarrage, déclaration et simulation d'un paiement.
import type { Paiement } from "@/generated/prisma/client";
import { formatFCFA } from "@/lib/format";
import { db } from "@/server/db";
import { type Cible, trouverCible } from "@/server/inscriptions/cible";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { INSCRIPTION_INTROUVABLE } from "@/server/inscriptions/recherche";
import { genererTransactionId } from "@/server/reference";
import type { StatutPaiement } from "@/server/validation/constantes";
import type {
  DonneesDeclarerPaiement,
  DonneesDemarrerPaiement,
} from "@/server/validation/paiement";

import { encaisseEnLigne, obtenirPrestataire } from ".";
import { choisirPrestataire } from "./configuration";
import { bornesEnLigne, refuseEnLigne } from "./plafond";
import { appliquerEtat, consignerIndisponibilite, MOTIF_ECHEC } from "./rapprochement";
import {
  enregistrerDeclaration,
  enregistrerEchec,
  enregistrerOuverture,
  enregistrerSucces,
  REFUS_PAIEMENT,
  reserverPaiement,
} from "./transitions";
import { DEVISE, type EtatTransaction, type PaymentProvider } from "./types";

export const PAIEMENT_INDISPONIBLE =
  "Le paiement en ligne est momentanément indisponible. Réessayez dans quelques minutes.";
export const PAIEMENT_EN_PREPARATION =
  "Votre paiement est en cours de préparation. Patientez quelques instants puis réessayez.";
export const MONTANT_MODIFIE =
  "Votre inscription vient d’être modifiée. Relancez le paiement pour régler le bon montant.";
export const VIREMENT_SEULEMENT =
  "Seul un virement bancaire peut être déclaré. Pour les autres moyens, utilisez le paiement en ligne.";
/** Quand le paiement en ligne refuse le montant, rien ne doit y renvoyer. */
export const VIREMENT_IMPOSE = "Pour ce montant, seul un virement bancaire peut être déclaré.";
export const SIMULATION_INDISPONIBLE = "La simulation de paiement n’est pas disponible.";
export const SIMULATION_INTROUVABLE = "Ce paiement simulé est introuvable.";
export const SIMULATION_TERMINEE =
  "Ce paiement simulé est terminé. Relancez un paiement depuis votre inscription.";

/** Au-delà, une ouverture sans adresse de paiement a été interrompue. */
const DELAI_PREPARATION_MS = 60_000;

/** Ce que l'interface doit faire après `demarrerPaiement`. */
export type PaiementDemarre = { reference: string; montantFcfa: number } & (
  /** Le nom du prestataire n'est pas renvoyé : le navigateur n'a pas à le connaître. */
  | { etape: "redirection"; url: string }
  /** Afficher le formulaire de déclaration (moyen et référence). */
  | { etape: "declaration" }
  /** Le paiement précédent avait abouti : l'inscription est payée. */
  | { etape: "confirme" }
  /** Une somme a été encaissée, le comité doit la vérifier. */
  | { etape: "verification" }
);

async function exigerCible({ reference, email }: DonneesDemarrerPaiement): Promise<Cible> {
  const cible = await trouverCible(reference, email);
  if (!cible) throw new ErreurMetier(INSCRIPTION_INTROUVABLE);
  if (cible.statut !== "EN_ATTENTE_PAIEMENT") {
    throw new ErreurMetier(REFUS_PAIEMENT[cible.statut]);
  }
  return cible;
}

async function ouvrir(
  provider: PaymentProvider,
  cible: Cible,
  paiement: Paiement,
): Promise<string> {
  let ouverture;
  try {
    ouverture = await provider.ouvrir({
      transactionId: paiement.transactionId,
      reference: cible.reference,
      montantFcfa: paiement.montantFcfa,
      email: cible.email,
      nom: cible.nom,
      prenoms: cible.prenoms,
      telephone: cible.telephone,
    });
  } catch (erreur) {
    consignerIndisponibilite(cible.reference, erreur);
    await enregistrerEchec(
      paiement.id,
      provider.prestataire,
      "Le paiement en ligne n’a pas pu être ouvert.",
    );
    throw new ErreurMetier(PAIEMENT_INDISPONIBLE);
  }
  if (!(await enregistrerOuverture(paiement.id, ouverture))) {
    throw new ErreurMetier(MONTANT_MODIFIE);
  }
  return ouverture.urlPaiement;
}

/**
 * Démarrages répétés : le paiement déjà ouvert est repris, jamais dupliqué. Son
 * état est d'abord relu chez le prestataire, ce qui rattrape une notification
 * perdue et évite de faire payer deux fois.
 */
export async function demarrer(donnees: DonneesDemarrerPaiement): Promise<PaiementDemarre> {
  const cible = await exigerCible(donnees);
  const provider = obtenirPrestataire();
  const base = { reference: cible.reference, montantFcfa: cible.montantFcfa };

  if (!provider.enLigne) return { ...base, etape: "declaration" };
  if (refuseEnLigne(provider.prestataire, cible.montantFcfa)) {
    const bornes = bornesEnLigne(provider.prestataire);
    const accepte =
      bornes && bornes.maxFcfa !== null
        ? `les montants de ${formatFCFA(bornes.minFcfa)} à ${formatFCFA(bornes.maxFcfa)}`
        : `les montants à partir de ${formatFCFA(bornes?.minFcfa ?? 0)}`;
    throw new ErreurMetier(
      `Le paiement en ligne accepte ${accepte}. Réglez par virement bancaire, puis déclarez votre paiement.`,
    );
  }

  // Deux tours suffisent : reprendre un paiement terminé, puis en ouvrir un nouveau.
  for (let tour = 0; tour < 2; tour++) {
    const { cible: actuelle, paiement, nouveau } = await reserverPaiement(cible, provider);
    const suite = { reference: actuelle.reference, montantFcfa: paiement.montantFcfa };
    const redirection = (url: string): PaiementDemarre => ({
      ...suite,
      etape: "redirection",
      url,
    });

    if (nouveau) return redirection(await ouvrir(provider, actuelle, paiement));

    if (!paiement.urlPaiement) {
      if (Date.now() - paiement.createdAt.getTime() < DELAI_PREPARATION_MS) {
        throw new ErreurMetier(PAIEMENT_EN_PREPARATION);
      }
      await enregistrerEchec(paiement.id, provider.prestataire, MOTIF_ECHEC.INTERROMPU);
      continue;
    }

    let etat: EtatTransaction;
    try {
      etat = await provider.consulter(paiement.transactionId);
    } catch (erreur) {
      // Reprendre la même transaction ne peut pas débiter deux fois.
      consignerIndisponibilite(actuelle.reference, erreur);
      return redirection(paiement.urlPaiement);
    }
    if (etat.etat === "EN_COURS") {
      // Le prestataire n'annonce pas toujours l'expiration de son lien : au-delà de
      // sa durée de vie, un nouveau paiement est ouvert plutôt qu'un lien mort.
      const age = Date.now() - paiement.createdAt.getTime();
      if (provider.validiteLienMs === undefined || age <= provider.validiteLienMs) {
        return redirection(paiement.urlPaiement);
      }
      etat = { etat: "EXPIREE" };
    }

    const statut = await appliquerEtat(paiement.id, provider.prestataire, etat);
    if (statut === "CONFIRME") return { ...suite, etape: "confirme" };
    if (statut === "A_VERIFIER") return { ...suite, etape: "verification" };
    if (etat.etat === "EXPIREE") {
      await enregistrerEchec(paiement.id, provider.prestataire, MOTIF_ECHEC.EXPIRE);
    }
  }
  throw new ErreurMetier(PAIEMENT_INDISPONIBLE);
}

export async function declarer(
  donnees: DonneesDeclarerPaiement,
): Promise<{ reference: string; montantFcfa: number; statut: "PAIEMENT_A_VERIFIER" }> {
  const cible = await exigerCible(donnees);
  // Avec un vrai paiement en ligne, une déclaration Mobile Money le doublerait.
  const actif = choisirPrestataire();
  if (encaisseEnLigne(actif) && donnees.moyen !== "VIREMENT") {
    const impose = refuseEnLigne(actif, cible.montantFcfa);
    throw new ErreurMetier(impose ? VIREMENT_IMPOSE : VIREMENT_SEULEMENT, "moyen");
  }
  const { reference, montantFcfa } = await enregistrerDeclaration(cible, {
    transactionId: genererTransactionId(),
    moyen: donnees.moyen,
    referenceTransaction: donnees.referenceTransaction,
  });
  return { reference, montantFcfa, statut: "PAIEMENT_A_VERIFIER" };
}

// --- Simulation ---

export interface PaiementSimule {
  transactionId: string;
  /** Référence du dossier ou du club. */
  reference: string;
  montantFcfa: number;
  statut: StatutPaiement;
}

async function lireSimulation(transactionId: string) {
  // Vérifié à chaque appel : ces fonctions sont joignables par une requête directe.
  if (choisirPrestataire() !== "SIMULATION") throw new ErreurMetier(SIMULATION_INDISPONIBLE);
  const paiement = await db.paiement.findUnique({
    where: { transactionId, prestataire: "SIMULATION" },
    include: {
      dossier: { select: { reference: true } },
      inscriptionClub: { select: { reference: true } },
    },
  });
  const reference = paiement?.dossier?.reference ?? paiement?.inscriptionClub?.reference;
  if (!paiement || !reference) throw new ErreurMetier(SIMULATION_INTROUVABLE);
  return { paiement, reference };
}

export async function lirePaiementSimule(transactionId: string): Promise<PaiementSimule> {
  const { paiement, reference } = await lireSimulation(transactionId);
  const { montantFcfa, statut } = paiement;
  return { transactionId, reference, montantFcfa, statut };
}

/** Suit le même chemin qu'un succès réel, y compris pour un paiement annulé. */
export async function confirmerSimulation(transactionId: string): Promise<PaiementSimule> {
  const { paiement } = await lireSimulation(transactionId);
  if (paiement.statut === "ECHOUE") throw new ErreurMetier(SIMULATION_TERMINEE);
  await enregistrerSucces(paiement.id, "SIMULATION", {
    etat: "REUSSIE",
    montantFcfa: paiement.montantFcfa,
    devise: DEVISE,
    referencePrestataire: null,
  });
  return lirePaiementSimule(transactionId);
}

export async function refuserSimulation(transactionId: string): Promise<PaiementSimule> {
  const { paiement } = await lireSimulation(transactionId);
  if (paiement.statut !== "INITIE" && paiement.statut !== "ECHOUE") {
    throw new ErreurMetier(SIMULATION_TERMINEE);
  }
  await enregistrerEchec(paiement.id, "SIMULATION", "Paiement simulé refusé.");
  return lirePaiementSimule(transactionId);
}
