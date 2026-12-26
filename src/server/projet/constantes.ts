// Valeurs des enums du module (identiques à `prisma/schema.prisma`) et libellés
// français. Module pur, importable côté formulaire.

export const ROLES_COMMISSION = ["RESPONSABLE", "MEMBRE"] as const;
export type RoleCommission = (typeof ROLES_COMMISSION)[number];
export const LIBELLES_ROLE_COMMISSION: Record<RoleCommission, string> = {
  RESPONSABLE: "Responsable",
  MEMBRE: "Membre",
};

/** De la moins à la plus urgente. SQLite trierait par ordre alphabétique : voir `RANG_PRIORITE`. */
export const PRIORITES_ACTIVITE = ["BASSE", "NORMALE", "HAUTE", "CRITIQUE"] as const;
export type PrioriteActivite = (typeof PRIORITES_ACTIVITE)[number];
export const LIBELLES_PRIORITE_ACTIVITE: Record<PrioriteActivite, string> = {
  BASSE: "Basse",
  NORMALE: "Normale",
  HAUTE: "Haute",
  CRITIQUE: "Critique",
};
/** Pour trier en mémoire : plus le rang est élevé, plus l'activité est urgente. */
export const RANG_PRIORITE: Record<PrioriteActivite, number> = {
  BASSE: 0,
  NORMALE: 1,
  HAUTE: 2,
  CRITIQUE: 3,
};

export const STATUTS_ACTIVITE = [
  "A_FAIRE",
  "EN_COURS",
  "BLOQUEE",
  "TERMINEE",
  "ANNULEE",
] as const;
export type StatutActivite = (typeof STATUTS_ACTIVITE)[number];
export const LIBELLES_STATUT_ACTIVITE: Record<StatutActivite, string> = {
  A_FAIRE: "À faire",
  EN_COURS: "En cours",
  BLOQUEE: "Bloquée",
  TERMINEE: "Terminée",
  ANNULEE: "Annulée",
};

/** Statuts d'une activité close : ni en retard, ni à rappeler. */
export const STATUTS_CLOS = ["TERMINEE", "ANNULEE"] as const satisfies StatutActivite[];
export const STATUTS_OUVERTS = [
  "A_FAIRE",
  "EN_COURS",
  "BLOQUEE",
] as const satisfies StatutActivite[];

export function estClos(statut: StatutActivite): boolean {
  return (STATUTS_CLOS as readonly StatutActivite[]).includes(statut);
}

export const STATUTS_JALON = ["A_VENIR", "ATTEINT", "ANNULE"] as const;
export type StatutJalon = (typeof STATUTS_JALON)[number];
export const LIBELLES_STATUT_JALON: Record<StatutJalon, string> = {
  A_VENIR: "À venir",
  ATTEINT: "Atteint",
  ANNULE: "Annulé",
};

export const PRECISIONS_ECHEANCE = ["JOUR", "MOIS", "SANS_DATE"] as const;
export type PrecisionEcheance = (typeof PRECISIONS_ECHEANCE)[number];
export const LIBELLES_PRECISION_ECHEANCE: Record<PrecisionEcheance, string> = {
  JOUR: "Jour précis",
  MOIS: "Mois",
  SANS_DATE: "Sans date",
};

export const STATUTS_COMPTE_RENDU = ["BROUILLON", "VALIDE"] as const;
export type StatutCompteRendu = (typeof STATUTS_COMPTE_RENDU)[number];
export const LIBELLES_STATUT_COMPTE_RENDU: Record<StatutCompteRendu, string> = {
  BROUILLON: "Brouillon",
  VALIDE: "Validé",
};

export const STATUTS_DEPENSE = ["ENGAGEE", "PAYEE"] as const;
export type StatutDepense = (typeof STATUTS_DEPENSE)[number];
export const LIBELLES_STATUT_DEPENSE: Record<StatutDepense, string> = {
  ENGAGEE: "Engagée",
  PAYEE: "Payée",
};

export const TYPES_NOTIFICATION = [
  "ACTIVITE_ATTRIBUEE",
  "ECHEANCE_PROCHE",
  "ACTIVITE_EN_RETARD",
  "MENTION",
  "DECISION_REUNION",
  "DEPENSE_A_VALIDER",
  "RELANCE_SPONSOR",
] as const;
export type TypeNotification = (typeof TYPES_NOTIFICATION)[number];
export const LIBELLES_TYPE_NOTIFICATION: Record<TypeNotification, string> = {
  ACTIVITE_ATTRIBUEE: "Activité attribuée",
  ECHEANCE_PROCHE: "Échéance proche",
  ACTIVITE_EN_RETARD: "Activité en retard",
  MENTION: "Mention",
  DECISION_REUNION: "Décision de réunion",
  DEPENSE_A_VALIDER: "Dépense à valider",
  RELANCE_SPONSOR: "Relance de sponsor",
};

export const TYPES_RAPPEL = [
  "ACTIVITE_ATTRIBUEE",
  "ECHEANCE_SEPT_JOURS",
  "ECHEANCE_DEMAIN",
  "RECAPITULATIF_RETARDS",
] as const;
export type TypeRappel = (typeof TYPES_RAPPEL)[number];
export const LIBELLES_TYPE_RAPPEL: Record<TypeRappel, string> = {
  ACTIVITE_ATTRIBUEE: "Activité attribuée",
  ECHEANCE_SEPT_JOURS: "Échéance dans 7 jours",
  ECHEANCE_DEMAIN: "Échéance demain",
  RECAPITULATIF_RETARDS: "Récapitulatif des retards",
};

export const STATUTS_ENVOI = ["RESERVE", "ENVOYE", "ECHEC"] as const;
export type StatutEnvoi = (typeof STATUTS_ENVOI)[number];
export const LIBELLES_STATUT_ENVOI: Record<StatutEnvoi, string> = {
  RESERVE: "En cours d’envoi",
  ENVOYE: "Envoyé",
  ECHEC: "Échec",
};

/** Valeurs de `HistoriqueActivite.champ` (texte en base, sans enum). */
export const CHAMPS_HISTORIQUE = [
  "creation",
  "titre",
  "description",
  "commission",
  "responsable",
  "participants",
  "priorite",
  "statut",
  "motifBlocage",
  "avancement",
  "dateDebut",
  "echeance",
  "jalon",
  "sousTaches",
  "etiquettes",
  "piecesJointes",
] as const;
export type ChampHistorique = (typeof CHAMPS_HISTORIQUE)[number];
export const LIBELLES_CHAMP_HISTORIQUE: Record<ChampHistorique, string> = {
  creation: "Création",
  titre: "Titre",
  description: "Description",
  commission: "Commission",
  responsable: "Responsable",
  participants: "Participants",
  priorite: "Priorité",
  statut: "Statut",
  motifBlocage: "Motif de blocage",
  avancement: "Avancement",
  dateDebut: "Date de début",
  echeance: "Échéance",
  jalon: "Jalon",
  sousTaches: "Sous-tâches",
  etiquettes: "Étiquettes",
  piecesJointes: "Pièces jointes",
};
