// Adresses des écrans des profils. Module pur. Seuls des identifiants techniques y figurent.
const id = (valeur: string) => encodeURIComponent(valeur);

export const CHEMINS_PROFILS = {
  monProfil: "/admin/mon-profil",
  annuaire: "/admin/annuaire",
  fiche: (compte: string) => `/admin/annuaire/${id(compte)}`,
  /** Administration des profils (administrateurs). */
  gestion: "/admin/annuaire/profils",
  corriger: (compte: string) => `/admin/annuaire/profils/${id(compte)}`,
} as const;
