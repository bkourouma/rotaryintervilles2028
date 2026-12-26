// Adresses des écrans « Envois ». Module pur. Seuls des identifiants techniques y figurent.
const ENVOIS = "/admin/communication";
const id = (valeur: string) => encodeURIComponent(valeur);

export const CHEMINS = {
  envois: ENVOIS,
  nouveau: `${ENVOIS}/nouveau`,
  /** Reprendre un brouillon dans le parcours « Nouveau message ». */
  reprendre: (campagne: string) => `${ENVOIS}/nouveau?brouillon=${id(campagne)}`,
  /** Nouveau message à partir d’un modèle. */
  depuisModele: (modele: string) => `${ENVOIS}/nouveau?modele=${id(modele)}`,
  campagne: (campagne: string) => `${ENVOIS}/${id(campagne)}`,
  whatsapp: (campagne: string) => `${ENVOIS}/${id(campagne)}/whatsapp`,
  export: (campagne: string) => `/api/communication/export?campagneId=${id(campagne)}`,
  modeles: `${ENVOIS}/modeles`,
  desinscriptions: `${ENVOIS}/desinscriptions`,
  reglages: `${ENVOIS}/reglages`,
} as const;
