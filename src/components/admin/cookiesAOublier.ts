// Registre des cookies effacés à la déconnexion de l’espace du comité. Chaque module déclare les
// siens dans son dossier (`COOKIES_A_OUBLIER`, module pur) ; ici : un import et une entrée.
// Ils doivent être posés avec `path: "/admin"`, `httpOnly` et `sameSite: "strict"` (voir
// `optionsRecherche`) : l’effacement reprend ces attributs.
// `tests/admin/cookies.test.ts` échoue sur un nom de cookie ni déclaré ni conservé.
import { COOKIES_A_OUBLIER as bibliotheque } from "./documents/bibliotheque/memoire";
import { COOKIES_A_OUBLIER as annuaire } from "./profils/annuaire/memoire";
import { COOKIES_A_OUBLIER as activites } from "./projet/activites/cookies";
import { COOKIES_A_OUBLIER as recherches } from "./recherche/memoire";
import { COOKIES_A_OUBLIER as entreprises } from "./sponsors/entreprises/memoire";

export const COOKIES_A_OUBLIER: readonly string[] = [
  ...recherches,
  ...activites,
  ...bibliotheque,
  ...entreprises,
  ...annuaire,
];
