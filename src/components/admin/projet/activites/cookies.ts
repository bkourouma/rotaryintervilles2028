// Noms des cookies des activités. Module pur ; la lecture et l’écriture sont dans `memoriser.ts`.

export const COOKIE_FILTRES = "comite_filtres_activites";

/** Effacés à la déconnexion (voir `../../cookiesAOublier.ts`). */
export const COOKIES_A_OUBLIER: readonly string[] = [COOKIE_FILTRES];
