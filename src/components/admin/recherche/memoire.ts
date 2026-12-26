// Mémoire de la recherche : un nom ou une adresse e-mail n'entre jamais dans l'adresse.
// Module pur ; l'écriture passe par `actions.ts`, la lecture par les pages.

export type Rubrique = "dossiers" | "clubs";

export interface Termes {
  recherche: string;
  club: string;
}

export const COOKIES_RECHERCHE: Record<Rubrique, string> = {
  dossiers: "comite_recherche_dossiers",
  clubs: "comite_recherche_clubs",
};

/** Effacés à la déconnexion (voir `../cookiesAOublier.ts`) : un terme peut contenir un nom. */
export const COOKIES_A_OUBLIER: readonly string[] = Object.values(COOKIES_RECHERCHE);

export const DUREE_RECHERCHE_S = 30 * 60;
const LONGUEUR_MAX = 100;
const SANS_TERMES: Termes = { recherche: "", club: "" };

/** Effacer exige le même `path` : passer `0` avec une valeur vide. */
export function optionsRecherche(maxAge: number, production: boolean) {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: production,
    path: "/admin",
    maxAge,
  } as const;
}

export function nettoyerTerme(valeur: unknown): string {
  if (typeof valeur !== "string") return "";
  return valeur.replace(/\s+/g, " ").trim().slice(0, LONGUEUR_MAX).trim();
}

export function ecrireTermes(termes: Termes): string {
  return JSON.stringify([termes.recherche, termes.club]);
}

/** Un cookie absent ou abîmé vaut « aucune recherche ». */
export function lireTermes(valeur: string | undefined): Termes {
  if (!valeur) return SANS_TERMES;
  try {
    const lu: unknown = JSON.parse(valeur);
    if (!Array.isArray(lu)) return SANS_TERMES;
    return { recherche: nettoyerTerme(lu[0]), club: nettoyerTerme(lu[1]) };
  } catch {
    return SANS_TERMES;
  }
}
