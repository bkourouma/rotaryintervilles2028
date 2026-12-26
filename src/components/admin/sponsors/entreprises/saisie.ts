// Saisie de l’import d’entreprises : contrôles avant l’envoi. Module pur.

/** Le moteur admet 200 000 caractères : au plus 600 000 octets, sous la limite des actions. */
export const TAILLE_MAX_IMPORT = 600_000;

export const MESSAGES_IMPORT = {
  RIEN: "Choisissez un fichier CSV, ou collez son texte.",
  LES_DEUX: "Envoyez un fichier ou collez le texte, pas les deux.",
  TROP_GROS: "L’envoi dépasse 600\u00A0Ko. Découpez-le, puis importez chaque partie.",
  PAS_CSV:
    "Choisissez un fichier CSV. Depuis un tableur, enregistrez au format « CSV UTF-8 ».",
} as const;

/** Pourquoi cet envoi ne partira pas ; `null` s’il peut partir. */
export function refusImport(
  fichier: { name: string; size: number } | null,
  texte: string,
): string | null {
  const colle = texte.trim() !== "";
  if (fichier && colle) return MESSAGES_IMPORT.LES_DEUX;
  if (!fichier && !colle) return MESSAGES_IMPORT.RIEN;
  if (fichier && !/\.(csv|txt)$/i.test(fichier.name)) return MESSAGES_IMPORT.PAS_CSV;
  const taille = fichier ? fichier.size : new TextEncoder().encode(texte).length;
  return taille > TAILLE_MAX_IMPORT ? MESSAGES_IMPORT.TROP_GROS : null;
}

/** Le champ fichier vide d’un formulaire donne un fichier sans nom : à ignorer. */
export function fichierChoisi(valeur: FormDataEntryValue | null): File | null {
  return valeur instanceof File && valeur.name !== "" ? valeur : null;
}
