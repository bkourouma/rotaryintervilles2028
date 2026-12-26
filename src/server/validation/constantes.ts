// Valeurs des enums (identiques à `prisma/schema.prisma`) et libellés français.
// Module pur, importable côté formulaire.
import { formules, type CodeFormule } from "@/content/formules";

export type { CodeFormule };

export const TYPES_DOSSIER = ["INDIVIDUELLE", "GROUPE"] as const;
export type TypeDossier = (typeof TYPES_DOSSIER)[number];
export const LIBELLES_TYPE_DOSSIER: Record<TypeDossier, string> = {
  INDIVIDUELLE: "Inscription individuelle",
  GROUPE: "Inscription de groupe",
};

export const STATUTS_DOSSIER = [
  "EN_ATTENTE_PAIEMENT",
  "PAIEMENT_A_VERIFIER",
  "PAYE",
  "ANNULE",
] as const;
export type StatutDossier = (typeof STATUTS_DOSSIER)[number];
export const LIBELLES_STATUT_DOSSIER: Record<StatutDossier, string> = {
  EN_ATTENTE_PAIEMENT: "En attente de paiement",
  PAIEMENT_A_VERIFIER: "Paiement à vérifier",
  PAYE: "Payé",
  ANNULE: "Annulé",
};

export const STATUTS_PAIEMENT = [
  "INITIE",
  "A_VERIFIER",
  "CONFIRME",
  "ECHOUE",
  "ANNULE",
] as const;
export type StatutPaiement = (typeof STATUTS_PAIEMENT)[number];
export const LIBELLES_STATUT_PAIEMENT: Record<StatutPaiement, string> = {
  INITIE: "Initié",
  A_VERIFIER: "À vérifier",
  CONFIRME: "Confirmé",
  ECHOUE: "Échoué",
  ANNULE: "Annulé",
};

export const QUALITES = ["ROTARIEN", "ROTARACTIEN", "CONJOINT", "INVITE"] as const;
export type Qualite = (typeof QUALITES)[number];
export const LIBELLES_QUALITE: Record<Qualite, string> = {
  ROTARIEN: "Rotarien",
  ROTARACTIEN: "Rotaractien",
  CONJOINT: "Conjoint",
  INVITE: "Invité",
};

export const CODES_FORMULE = [
  "PACK_GALA",
  "PACK_DEJEUNERS",
  "SIMPLE",
  "ROTARACT",
] as const satisfies readonly CodeFormule[];
// Les libellés viennent du contenu de l'édition.
export const LIBELLES_CODE_FORMULE = Object.fromEntries(
  formules.map((formule) => [formule.code, formule.libelle]),
) as Record<CodeFormule, string>;

export const TAILLES_TSHIRT = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;
export type TailleTshirt = (typeof TAILLES_TSHIRT)[number];
export const LIBELLES_TAILLE_TSHIRT: Record<TailleTshirt, string> = {
  XS: "XS",
  S: "S",
  M: "M",
  L: "L",
  XL: "XL",
  XXL: "XXL",
  XXXL: "XXXL",
};

export const JOURS_ARRIVEE = ["MERCREDI", "JEUDI", "VENDREDI", "SAMEDI"] as const;
export type JourArrivee = (typeof JOURS_ARRIVEE)[number];
export const LIBELLES_JOUR_ARRIVEE: Record<JourArrivee, string> = {
  MERCREDI: "Mercredi",
  JEUDI: "Jeudi",
  VENDREDI: "Vendredi",
  SAMEDI: "Samedi",
};

export const MODES_TRANSPORT = [
  "VOITURE_PERSONNELLE",
  "CAR_DE_CLUB",
  "TRANSPORT_EN_COMMUN",
  "AUTRE",
] as const;
export type ModeTransport = (typeof MODES_TRANSPORT)[number];
export const LIBELLES_MODE_TRANSPORT: Record<ModeTransport, string> = {
  VOITURE_PERSONNELLE: "Voiture personnelle",
  CAR_DE_CLUB: "Car de club",
  TRANSPORT_EN_COMMUN: "Transport en commun",
  AUTRE: "Autre",
};

export const HEBERGEMENTS = [
  "HOTEL_LA_GRACE",
  "AUTRE_HOTEL",
  "CHEZ_DES_PROCHES",
  "NON_DECIDE",
] as const;
export type Hebergement = (typeof HEBERGEMENTS)[number];
export const LIBELLES_HEBERGEMENT: Record<Hebergement, string> = {
  HOTEL_LA_GRACE: "Hôtel La Grâce",
  AUTRE_HOTEL: "Autre hôtel",
  CHEZ_DES_PROCHES: "Chez des proches",
  NON_DECIDE: "Pas encore décidé",
};

export const MOYENS_PAIEMENT = [
  "ORANGE_MONEY",
  "MTN",
  "MOOV",
  "WAVE",
  "CARTE",
  "VIREMENT",
] as const;
export type MoyenPaiement = (typeof MOYENS_PAIEMENT)[number];
export const LIBELLES_MOYEN_PAIEMENT: Record<MoyenPaiement, string> = {
  ORANGE_MONEY: "Orange Money",
  MTN: "MTN Mobile Money",
  MOOV: "Moov Money",
  WAVE: "Wave",
  CARTE: "Carte bancaire",
  VIREMENT: "Virement bancaire",
};

export const PRESTATAIRES = ["SIMULATION", "DECLARE", "CINETPAY", "PAYSECUREHUB"] as const;
export type Prestataire = (typeof PRESTATAIRES)[number];
export const LIBELLES_PRESTATAIRE: Record<Prestataire, string> = {
  SIMULATION: "Simulation",
  DECLARE: "Paiement déclaré",
  CINETPAY: "CinetPay",
  PAYSECUREHUB: "PaySecureHub",
};

export const FORMATS_INTERET = [
  "PARTENARIAT_EVENEMENT",
  "TABLE_HONNEUR",
  "STAND_VILLAGE",
  "SOUTIEN_ACTION_INTERET_PUBLIC",
  "AUTRE",
] as const;
export type FormatInteret = (typeof FORMATS_INTERET)[number];
export const LIBELLES_FORMAT_INTERET: Record<FormatInteret, string> = {
  PARTENARIAT_EVENEMENT: "Partenariat de l'événement",
  TABLE_HONNEUR: "Table d'honneur",
  STAND_VILLAGE: "Stand au village",
  SOUTIEN_ACTION_INTERET_PUBLIC: "Soutien à l'action d'intérêt public",
  AUTRE: "Autre",
};

export const ROLES_COMITE = ["ADMINISTRATEUR", "MEMBRE"] as const;
export type RoleComite = (typeof ROLES_COMITE)[number];
export const LIBELLES_ROLE_COMITE: Record<RoleComite, string> = {
  ADMINISTRATEUR: "Administrateur",
  MEMBRE: "Membre",
};
