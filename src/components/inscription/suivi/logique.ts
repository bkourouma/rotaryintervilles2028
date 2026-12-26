// Logique pure du suivi et du retour de paiement : ni React ni DOM.
import { RIEN_A_REGLER, type Reglement } from "@/components/inscription/paiement/mode";
import type { Scene } from "@/components/inscription/parcours/Decor";
import type { VueInscription, VuePaiement } from "@/server/inscriptions/recherche";
import { erreursZod, type Erreurs } from "@/server/types";
import type { CodeFormule, StatutDossier, StatutPaiement } from "@/server/validation/constantes";
import { rechercheSchema } from "@/server/validation/inscription";

export interface Identifiants {
  reference: string;
  email: string;
}

/** Pré-validation de la recherche, avec les valeurs normalisées comme au serveur. */
export function lireRecherche(saisie: {
  reference: unknown;
  email: unknown;
}): { donnees: Identifiants } | { erreurs: Erreurs } {
  const lu = rechercheSchema.safeParse(saisie);
  return lu.success ? { donnees: lu.data } : { erreurs: erreursZod(lu.error) };
}

/** Référence reçue dans l’URL : jamais crue, seulement proposée dans le champ. */
export function referenceUrl(valeur: unknown): string {
  if (typeof valeur !== "string") return "";
  const reference = valeur.trim().toUpperCase();
  return /^[A-Z0-9-]{1,20}$/.test(reference) ? reference : "";
}

export type Issue = "succes" | "echec" | null;

export function issueUrl(valeur: unknown): Issue {
  return valeur === "succes" || valeur === "echec" ? valeur : null;
}

export function montantDe(vue: VueInscription): number {
  return vue.genre === "club" ? vue.montantFcfa : vue.montantTotalFcfa;
}

export type Situation =
  | "paye"
  | "verification"
  | "annule"
  | "attente"
  | "ouvert"
  | "echec"
  /** Un versement déclaré que le comité n’a pas validé. */
  | "refuse";

/** Le statut relu en base, précisé par le dernier paiement tant qu’il reste à payer. */
export function situation(vue: {
  statut: StatutDossier;
  paiements: readonly Pick<VuePaiement, "statut" | "referenceDeclaree">[];
}): Situation {
  if (vue.statut === "PAYE") return "paye";
  if (vue.statut === "PAIEMENT_A_VERIFIER") return "verification";
  if (vue.statut === "ANNULE") return "annule";
  // Les paiements arrivent du plus récent au plus ancien.
  const dernier = vue.paiements[0];
  if (dernier?.statut === "ECHOUE") return dernier.referenceDeclaree ? "refuse" : "echec";
  return dernier?.statut === "INITIE" ? "ouvert" : "attente";
}

/** Motif du dernier paiement échoué, montré seulement si l’écran dit un échec ou un refus. */
export function motifEchec(
  etat: Situation,
  paiements: readonly Pick<VuePaiement, "statut" | "motifRefus">[],
): string | null {
  if (etat !== "echec" && etat !== "refuse") return null;
  return paiements[0]?.statut === "ECHOUE" ? paiements[0].motifRefus : null;
}

export interface TexteSituation {
  /** Titre de l’écran de retour. */
  titre: string;
  suite: string;
}

const DECLARER = "déclarez ce versement avec « J’ai déjà payé »";

/** Ce que peut faire, hors paiement en ligne, la personne qui n’a pas encore été débitée. */
const SINON: Record<Exclude<Reglement, "en-ligne">, string> = {
  coordonnees: "Sinon, envoyez le montant aux coordonnées ci-dessous.",
  "a-venir": `Sinon, ${RIEN_A_REGLER.charAt(0).toLowerCase()}${RIEN_A_REGLER.slice(1)}`,
};

const SUITE_ATTENTE: Record<Reglement, string> = {
  "en-ligne": "Réglez le montant pour valider l’inscription.",
  coordonnees: "Il reste à régler le montant ci-dessous pour valider l’inscription.",
  "a-venir": `Votre inscription est enregistrée. ${RIEN_A_REGLER}`,
};

/** Un seul message par situation, qui ne propose que ce que le mode de règlement permet. */
export function texteSituation(etat: Situation, reglement: Reglement): TexteSituation {
  const enLigne = reglement === "en-ligne";
  switch (etat) {
    case "paye":
      return { titre: "Inscription payée", suite: "Vous n’avez plus rien à régler." };
    case "verification":
      return {
        titre: "Paiement à vérifier",
        suite:
          "Le comité doit vérifier votre paiement. Ne payez pas une seconde fois : le statut changera après cette vérification.",
      };
    case "annule":
      return {
        titre: "Inscription annulée",
        suite: "Ne payez pas. Pour toute question, adressez-vous au comité.",
      };
    case "attente":
      return {
        // Rien à régler et aucun paiement ouvert : ne pas annoncer un paiement attendu.
        titre: reglement === "a-venir" ? "Inscription enregistrée" : "Paiement en attente",
        suite: SUITE_ATTENTE[reglement],
      };
    case "ouvert":
      return {
        titre: "Paiement en attente",
        suite: enLigne
          ? "Un paiement a été ouvert, mais sa confirmation n’est pas arrivée. Si vous avez été débité, ne payez pas une seconde fois : actualisez le statut dans quelques instants. Sinon, reprenez le paiement."
          : `Un paiement a été ouvert, mais sa confirmation n’est pas arrivée. Si vous avez été débité, ne payez pas une seconde fois : ${DECLARER}. ${SINON[reglement]}`,
      };
    case "echec":
      return {
        titre: "Le paiement n’a pas abouti",
        suite: enLigne
          ? "Vous pouvez reprendre le paiement. Si vous avez été débité, ne payez pas une seconde fois et adressez-vous au comité."
          : `Si vous avez été débité, ne payez pas une seconde fois et adressez-vous au comité. ${SINON[reglement]}`,
      };
    case "refuse":
      return {
        titre: "Versement non validé",
        suite: enLigne
          ? "Le comité n’a pas validé le versement déclaré. Si vous avez été débité, ne payez pas une seconde fois et adressez-vous au comité. Sinon, réglez le montant en ligne."
          : "Le comité n’a pas validé le versement déclaré. Vérifiez la référence de la transaction, puis déclarez-le à nouveau, ou adressez-vous au comité.",
      };
  }
}

/** Après un retour annoncé réussi, on invite à la prudence tant que la base ne dit pas « payé ». */
export function suiteRetour(
  etat: Situation,
  issue: Issue,
  reglement: Reglement,
  paiements: readonly unknown[],
): string {
  if (etat !== "attente" || issue !== "succes") return texteSituation(etat, reglement).suite;
  if (paiements.length > 0) return texteSituation("ouvert", reglement).suite;
  return `Aucun paiement n’est enregistré pour cette inscription. Si vous avez été débité, ne payez pas une seconde fois : ${
    reglement === "en-ligne" ? "actualisez le statut dans quelques instants" : DECLARER
  }.`;
}

/** Après un refus ou un paiement resté ouvert, on reprend ; sinon, on commence. */
export function libelleReprise(etat: Situation): string | undefined {
  return etat === "echec" || etat === "ouvert" ? "Reprendre le paiement" : undefined;
}

/** Repère du plan en tête du suivi et du retour. */
export const SCENES_SITUATION: Record<Situation, Scene> = {
  paye: "antilope",
  verification: "roche",
  annule: "roche",
  attente: "cabosse",
  ouvert: "cabosse",
  echec: "singe",
  refuse: "singe",
};

export const LIBELLES_HISTORIQUE: Record<StatutPaiement, string> = {
  INITIE: "Paiement ouvert, non terminé",
  A_VERIFIER: "À vérifier par le comité",
  CONFIRME: "Paiement confirmé",
  ECHOUE: "Paiement non abouti",
  ANNULE: "Paiement remplacé ou annulé",
};

/** Les paiements remplacés ou annulés n’apprennent rien au payeur. */
export function paiementsUtiles<P extends Pick<VuePaiement, "statut">>(
  paiements: readonly P[],
): P[] {
  return paiements.filter((paiement) => paiement.statut !== "ANNULE");
}

export const FORMULE_FIGEE: Record<Exclude<StatutDossier, "EN_ATTENTE_PAIEMENT">, string> = {
  PAIEMENT_A_VERIFIER:
    "Un paiement est en cours de vérification : les formules ne peuvent plus être modifiées.",
  PAYE: "Le dossier est payé : les formules ne peuvent plus être modifiées.",
  ANNULE: "Le dossier est annulé : les formules ne peuvent plus être modifiées.",
};

/**
 * Report d’un changement de formule accepté. Le total est celui du serveur ; le tarif
 * du participant s’en déduit (les autres tarifs enregistrés ne changent pas).
 */
export function appliquerFormule(
  vue: VueInscription,
  participantId: string,
  formule: CodeFormule,
  montantTotalFcfa: number,
): VueInscription {
  if (vue.genre !== "dossier") return vue;
  const courant = vue.participants.find((p) => p.id === participantId);
  if (!courant || courant.formule === formule) return { ...vue, montantTotalFcfa };
  const autres = vue.participants.reduce(
    (total, p) => total + (p.id === participantId ? 0 : p.tarifFcfa),
    0,
  );
  return {
    ...vue,
    montantTotalFcfa,
    participants: vue.participants.map((p) =>
      p.id === participantId ? { ...p, formule, tarifFcfa: montantTotalFcfa - autres } : p,
    ),
    // Le serveur annule les paiements ouverts.
    paiements: vue.paiements.map((p) =>
      p.statut === "INITIE" ? { ...p, statut: "ANNULE" as const } : p,
    ),
  };
}
