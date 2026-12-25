// Valeurs des enums de la bibliothèque de documents (identiques à
// `prisma/schema.prisma`), libellés français et réglages. Module pur, importable côté
// formulaire.

export const STATUTS_DOCUMENT = ["BROUILLON", "VALIDE", "ARCHIVE"] as const;
export type StatutDocument = (typeof STATUTS_DOCUMENT)[number];
export const LIBELLES_STATUT_DOCUMENT: Record<StatutDocument, string> = {
  BROUILLON: "Brouillon",
  VALIDE: "Validé",
  ARCHIVE: "Archivé",
};

export const VISIBILITES_DOCUMENT = ["COMITE", "COMMISSION", "RESTREINT"] as const;
export type VisibiliteDocument = (typeof VISIBILITES_DOCUMENT)[number];
export const LIBELLES_VISIBILITE_DOCUMENT: Record<VisibiliteDocument, string> = {
  COMITE: "Tout le comité",
  COMMISSION: "Membres de la commission",
  RESTREINT: "Personnes désignées",
};

export const EVENEMENTS_DOCUMENT = [
  "DEPOT",
  "MODIFICATION",
  "NOUVELLE_VERSION",
  "RESTAURATION_VERSION",
  "TELECHARGEMENT",
  "DEPLACEMENT",
  "STATUT",
  "VISIBILITE",
  "LIEN",
  "SUPPRESSION",
  "RESTAURATION",
  "PURGE",
] as const;
export type EvenementDocument = (typeof EVENEMENTS_DOCUMENT)[number];
export const LIBELLES_EVENEMENT_DOCUMENT: Record<EvenementDocument, string> = {
  DEPOT: "Dépôt",
  MODIFICATION: "Modification",
  NOUVELLE_VERSION: "Nouvelle version",
  RESTAURATION_VERSION: "Version restaurée",
  TELECHARGEMENT: "Téléchargement",
  DEPLACEMENT: "Déplacement",
  STATUT: "Changement de statut",
  VISIBILITE: "Changement de visibilité",
  LIEN: "Lien ajouté ou retiré",
  SUPPRESSION: "Mise à la corbeille",
  RESTAURATION: "Sortie de la corbeille",
  PURGE: "Suppression définitive",
};

/** Espace commun, dans une adresse ou un formulaire ; en base, `commission` vaut `null`. */
export const ESPACE_COMMUN = "commun";
export const LIBELLE_ESPACE_COMMUN = "Espace commun";

/** Pendant ce délai, un document en corbeille peut être restauré. */
export const JOURS_CORBEILLE: number = 30;
/**
 * Délai avant qu'un document en corbeille puisse être supprimé définitivement. Égal au
 * précédent : rien n'est détruit tant qu'on peut le restaurer. 0 : purge possible aussitôt.
 */
export const JOURS_AVANT_PURGE: number = JOURS_CORBEILLE;

/** L'espace commun n'a pas de membres : la visibilité COMMISSION n'y a pas de sens. */
export function visibilitesPossibles(commission: string | null): VisibiliteDocument[] {
  return VISIBILITES_DOCUMENT.filter((v) => commission !== null || v !== "COMMISSION");
}

/** Visibilité d'un document déposé sans choix particulier. */
export function visibiliteParDefaut(commission: string | null): VisibiliteDocument {
  return commission === null ? "COMITE" : "COMMISSION";
}
