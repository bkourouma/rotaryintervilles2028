// Adresses propres à l’édition d’un profil. Seuls des identifiants techniques y figurent.
import { CHEMINS_PROFILS } from "../commun/chemins";

const suite = (compteId?: string) =>
  compteId ? `?compteId=${encodeURIComponent(compteId)}` : "";

/** Route du contrat, utilisée avec JavaScript. */
export const routePhoto = (compteId?: string) => `/api/profils/photo${suite(compteId)}`;

/** Route de l’écran, cible du formulaire sans JavaScript. */
export const relaisPhoto = (compteId?: string) =>
  `${CHEMINS_PROFILS.monProfil}/photo${suite(compteId)}`;

/** Page du formulaire : `compteId` seulement pour la correction par un administrateur. */
export const pageEdition = (compteId?: string) =>
  compteId ? CHEMINS_PROFILS.corriger(compteId) : CHEMINS_PROFILS.monProfil;
