// Valeurs des enums du module (identiques à `prisma/schema.prisma`) et libellés
// français. Module pur, importable côté formulaire.

export const CIVILITES = ["MADAME", "MONSIEUR"] as const;
export type Civilite = (typeof CIVILITES)[number];
export const LIBELLES_CIVILITE: Record<Civilite, string> = {
  MADAME: "Madame",
  MONSIEUR: "Monsieur",
};

/** Longueurs maximales des textes, comptées après nettoyage. */
export const LONGUEURS_MAX = {
  nom: 80,
  prenoms: 80,
  fonctionComite: 100,
  clubRotary: 100,
  fonctionClub: 100,
  classification: 100,
  ville: 80,
  biographie: 1200,
  distinctions: 300,
} as const;

/** En deçà, la biographie ne compte pas pour la complétude. */
export const LONGUEUR_MIN_BIOGRAPHIE = 80;

export const TAILLE_MAX_PHOTO = 8 * 1024 * 1024;
export const TAILLES_PHOTO = [160, 480, 960] as const;
export type TaillePhoto = (typeof TAILLES_PHOTO)[number];

/** Ce qu'il faut renseigner pour qu'un profil soit complet. */
export const ELEMENTS_REQUIS = [
  "nom",
  "prenoms",
  "fonctionComite",
  "photo",
  "biographie",
] as const;
export type ElementRequis = (typeof ELEMENTS_REQUIS)[number];
export const LIBELLES_ELEMENT_REQUIS: Record<ElementRequis, string> = {
  nom: "Nom",
  prenoms: "Prénoms",
  fonctionComite: "Fonction au comité",
  photo: "Photo",
  biographie: `Biographie (au moins ${LONGUEUR_MIN_BIOGRAPHIE} caractères)`,
};
