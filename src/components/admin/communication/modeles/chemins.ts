// Adresses propres aux modèles. Module pur : seuls des identifiants techniques y figurent.
import { CHEMINS } from "../commun/chemins";

const id = (valeur: string) => encodeURIComponent(valeur);

export const CHEMINS_MODELES = {
  liste: CHEMINS.modeles,
  nouveau: `${CHEMINS.modeles}/nouveau`,
  fiche: (modele: string) => `${CHEMINS.modeles}/${id(modele)}`,
  /** Créer un modèle à partir d’un autre. */
  copie: (modele: string) => `${CHEMINS.modeles}/nouveau?copie=${id(modele)}`,
} as const;
