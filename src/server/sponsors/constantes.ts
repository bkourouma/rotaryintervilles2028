// Valeurs des enums du module des sponsors (identiques à `prisma/schema.prisma`), libellés
// français et clés communes. Module pur, importable côté formulaire.
//
// Le format d'un partenariat reprend `FORMATS_INTERET` et `LIBELLES_FORMAT_INTERET` de
// `src/server/validation/constantes.ts`.
import { normaliser } from "@/server/admin/recherche";

export const ETAPES_SPONSOR = [
  "IDENTIFIE",
  "CONTACTE",
  "PROPOSITION_ENVOYEE",
  "EN_NEGOCIATION",
  "CONFIRME",
  "REFUSE",
  "SANS_SUITE",
] as const;
export type EtapeSponsor = (typeof ETAPES_SPONSOR)[number];
export const LIBELLES_ETAPE_SPONSOR: Record<EtapeSponsor, string> = {
  IDENTIFIE: "Identifié",
  CONTACTE: "Contacté",
  PROPOSITION_ENVOYEE: "Proposition envoyée",
  EN_NEGOCIATION: "En négociation",
  CONFIRME: "Confirmé",
  REFUSE: "Refusé",
  SANS_SUITE: "Sans suite",
};

/** Étapes auxquelles on ne passe qu'en donnant un motif. */
export const ETAPES_AVEC_MOTIF = ["REFUSE", "SANS_SUITE"] as const satisfies EtapeSponsor[];

export function motifObligatoire(etape: EtapeSponsor): boolean {
  return (ETAPES_AVEC_MOTIF as readonly EtapeSponsor[]).includes(etape);
}

export const ORIGINES_ENTREPRISE = ["DEMARCHAGE", "DEMANDE_RECUE", "RECOMMANDATION"] as const;
export type OrigineEntreprise = (typeof ORIGINES_ENTREPRISE)[number];
export const LIBELLES_ORIGINE_ENTREPRISE: Record<OrigineEntreprise, string> = {
  DEMARCHAGE: "Démarchage",
  DEMANDE_RECUE: "Demande reçue",
  RECOMMANDATION: "Recommandation",
};

export const NATURES_ENGAGEMENT = ["NUMERAIRE", "EN_NATURE"] as const;
export type NatureEngagement = (typeof NATURES_ENGAGEMENT)[number];
export const LIBELLES_NATURE_ENGAGEMENT: Record<NatureEngagement, string> = {
  NUMERAIRE: "Numéraire",
  EN_NATURE: "En nature",
};

export const MOYENS_VERSEMENT = [
  "VIREMENT",
  "CHEQUE",
  "ESPECES",
  "MOBILE_MONEY",
  "AUTRE",
] as const;
export type MoyenVersement = (typeof MOYENS_VERSEMENT)[number];
export const LIBELLES_MOYEN_VERSEMENT: Record<MoyenVersement, string> = {
  VIREMENT: "Virement",
  CHEQUE: "Chèque",
  ESPECES: "Espèces",
  MOBILE_MONEY: "Mobile Money",
  AUTRE: "Autre",
};

export const TYPES_ECHANGE = ["APPEL", "E_MAIL", "REUNION", "COURRIER", "AUTRE"] as const;
export type TypeEchange = (typeof TYPES_ECHANGE)[number];
export const LIBELLES_TYPE_ECHANGE: Record<TypeEchange, string> = {
  APPEL: "Appel",
  E_MAIL: "E-mail",
  REUNION: "Réunion",
  COURRIER: "Courrier",
  AUTRE: "Autre",
};

export const STATUTS_CONTREPARTIE = ["A_FAIRE", "EN_COURS", "FAITE"] as const;
export type StatutContrepartie = (typeof STATUTS_CONTREPARTIE)[number];
export const LIBELLES_STATUT_CONTREPARTIE: Record<StatutContrepartie, string> = {
  A_FAIRE: "À faire",
  EN_COURS: "En cours",
  FAITE: "Faite",
};

/** Identifiant de l'unique ligne de `ReglageSponsoring`. */
export const ID_REGLAGE_SPONSORING = "sponsoring";

/**
 * Début de `Notification.cle` pour une relance due. Sert aussi à retrouver ces
 * notifications quand un compte perd l'accès au module.
 */
export const PREFIXE_RELANCE_SPONSOR = "RELANCE_SPONSOR:";

/** Une relance ne s'annonce qu'une fois ; reportée à un autre jour, elle s'annonce de nouveau. */
export function cleRelance(echangeId: string, relanceLe: string): string {
  return `${PREFIXE_RELANCE_SPONSOR}${echangeId}:${relanceLe}`;
}

/**
 * Clé anti-doublon d'une entreprise (`Entreprise.cle`) : sa raison sociale sans casse,
 * accents ni ponctuation. Vide si le nom n'a ni lettre ni chiffre : à refuser.
 */
export function cleEntreprise(raisonSociale: string): string {
  return normaliser(raisonSociale)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
