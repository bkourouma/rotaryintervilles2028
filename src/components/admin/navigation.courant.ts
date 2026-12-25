// À part de `navigation.ts` : le navigateur ne reçoit pas la liste complète des liens.
import { ACCUEIL_COMITE } from "./url";

/** Page courante (`page`), rubrique qui la contient (`true`), ou rien. */
export function etatCourant(href: string, chemin: string | null): "page" | "true" | undefined {
  if (chemin === href) return "page";
  // Tout l’espace est sous /admin : l’accueil n’est courant que sur sa propre page.
  if (href !== ACCUEIL_COMITE && chemin?.startsWith(`${href}/`)) return "true";
  return undefined;
}
