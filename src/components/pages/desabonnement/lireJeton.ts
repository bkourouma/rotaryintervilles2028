/** Jeton de l’adresse, ou `null` s’il est absent, vide ou répété. Sa validité reste au serveur. */
export function lireJeton(valeur: string | string[] | undefined): string | null {
  return typeof valeur === "string" && valeur.trim() !== "" ? valeur : null;
}
