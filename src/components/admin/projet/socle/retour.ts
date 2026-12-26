// Page où revenir après une action. Module pur.
import { ACCUEIL_COMITE, construireLien } from "../../url";

const CHEMIN_COMITE = /^\/admin(?:\/[A-Za-z0-9-]+)*$/;
/** Paramètres à valeurs fermées, les seuls qui reviennent dans l’adresse. */
const CONSERVES = ["page", "statut", "mois", "semaine", "groupe", "colonne", "vue", "filtre"];

/** Toute adresse qui sort de l’espace du comité ramène à son accueil. */
export function cheminRetourProjet(valeur: unknown): string {
  if (typeof valeur !== "string") return ACCUEIL_COMITE;
  const [chemin, suite = ""] = valeur.split("#")[0].split("?");
  if (!CHEMIN_COMITE.test(chemin)) return ACCUEIL_COMITE;
  const recus = new URLSearchParams(suite);
  const conserves: Record<string, string> = {};
  for (const cle of CONSERVES) {
    const recu = recus.get(cle);
    if (recu && /^[A-Za-z0-9_-]{1,40}$/.test(recu)) conserves[cle] = recu;
  }
  return construireLien(chemin, conserves);
}
