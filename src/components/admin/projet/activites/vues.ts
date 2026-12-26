// Les trois vues des activités et leurs adresses. Module pur : seules des valeurs fermées
// (vue, regroupement, colonne, mois, semaine, page) entrent dans l’adresse.
import { cheminRetour } from "../../url";
import { PARAMETRES_PROJET } from "../socle/retour";

export const VUES = ["liste", "tableau", "calendrier"] as const;
export type Vue = (typeof VUES)[number];

export const LIBELLES_VUE: Record<Vue, string> = {
  liste: "Liste",
  tableau: "Tableau",
  calendrier: "Calendrier",
};

export const CHEMINS_VUE: Record<Vue, string> = {
  liste: "/admin/projet/activites",
  tableau: "/admin/projet/activites/tableau",
  calendrier: "/admin/projet/activites/calendrier",
};

export const NOUVELLE_ACTIVITE = "/admin/projet/activites/nouvelle";

/**
 * Vue où revenir après un changement de filtres, à sa première page. La colonne est oubliée :
 * le tableau ouvre celle qui a des résultats. Toute autre adresse ramène à la liste.
 */
export function retourVue(valeur: unknown): string {
  const [chemin, suite = ""] = cheminRetour(valeur, PARAMETRES_PROJET).split("?");
  if (!Object.values(CHEMINS_VUE).includes(chemin)) return CHEMINS_VUE.liste;
  const parametres = new URLSearchParams(suite);
  parametres.delete("page");
  parametres.delete("colonne");
  const reste = parametres.toString();
  return reste ? `${chemin}?${reste}` : chemin;
}
