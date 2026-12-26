// Mémoire de la recherche de documents : le texte cherché n’entre jamais dans l’adresse. La
// valeur porte le compte : sur un appareil partagé, un autre compte ne la relit pas.
// Module pur ; l’écriture passe par `actions.ts`, la lecture par la page.
import { nettoyerTerme } from "../../recherche/memoire";

export const COOKIE_RECHERCHE_DOCUMENTS = "comite_recherche_documents";

/** Effacés à la déconnexion (voir `../../cookiesAOublier.ts`). */
export const COOKIES_A_OUBLIER: readonly string[] = [
  COOKIE_RECHERCHE_DOCUMENTS,
];

export function ecrireRecherche(acteur: string, terme: string): string {
  return JSON.stringify([acteur, terme]);
}

/** Cookie absent, abîmé ou d’un autre compte : aucune recherche. */
export function lireRecherche(
  valeur: string | undefined,
  acteur: string,
): string {
  if (!valeur) return "";
  try {
    const lu: unknown = JSON.parse(valeur);
    return Array.isArray(lu) && lu[0] === acteur ? nettoyerTerme(lu[1]) : "";
  } catch {
    return "";
  }
}
