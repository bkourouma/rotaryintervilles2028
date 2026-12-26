// Adresses des écrans des sponsors. Aucune recherche, aucun nom ni montant dans l’adresse.
export const CHEMIN_SPONSORS = "/admin/sponsors";
export const CHEMIN_ENTREPRISES = "/admin/sponsors/entreprises";
export const CHEMIN_ETAPES = "/admin/sponsors/entreprises/etapes";
export const CHEMIN_NOUVELLE_ENTREPRISE = "/admin/sponsors/entreprises/nouvelle";
export const CHEMIN_IMPORT = "/admin/sponsors/entreprises/importer";
export const CHEMIN_A_FAIRE = "/admin/sponsors/a-faire";
export const CHEMIN_DEMANDES = "/admin/sponsors/demandes";
export const CHEMIN_REGLAGES_SPONSORS = "/admin/sponsors/reglages";

export const lienEntreprise = (id: string) => `${CHEMIN_ENTREPRISES}/${encodeURIComponent(id)}`;
