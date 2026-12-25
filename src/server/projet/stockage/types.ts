// Types de fichiers admis et tailles maximales. Module pur, importable côté formulaire.

const MO = 1024 * 1024;
export const TAILLE_MAX_PIECE_JOINTE = 10 * MO;
export const TAILLE_MAX_DOCUMENT = 25 * MO;

export function messageTropGros(tailleMax: number): string {
  return `Ce fichier dépasse la taille maximale de ${Math.floor(tailleMax / MO)} Mo.`;
}

const OOXML = "application/vnd.openxmlformats-officedocument";
const ODF = "application/vnd.oasis.opendocument";

/**
 * Liste blanche, par extension. Volontairement absents : anciens formats .doc, .xls et
 * .ppt et variantes à macros (.docm, .xlsm…), qui peuvent porter du code ; SVG et HTML,
 * qui s'exécutent dans un navigateur ; archives.
 */
export const TYPES_FICHIER = {
  pdf: { mime: "application/pdf", libelle: "PDF" },
  jpg: { mime: "image/jpeg", libelle: "Image JPEG" },
  jpeg: { mime: "image/jpeg", libelle: "Image JPEG" },
  png: { mime: "image/png", libelle: "Image PNG" },
  webp: { mime: "image/webp", libelle: "Image WebP" },
  docx: { mime: `${OOXML}.wordprocessingml.document`, libelle: "Document Word" },
  xlsx: { mime: `${OOXML}.spreadsheetml.sheet`, libelle: "Classeur Excel" },
  pptx: { mime: `${OOXML}.presentationml.presentation`, libelle: "Présentation PowerPoint" },
  odt: { mime: `${ODF}.text`, libelle: "Document OpenDocument" },
  ods: { mime: `${ODF}.spreadsheet`, libelle: "Classeur OpenDocument" },
  odp: { mime: `${ODF}.presentation`, libelle: "Présentation OpenDocument" },
  txt: { mime: "text/plain", libelle: "Texte" },
  csv: { mime: "text/csv", libelle: "Tableau CSV" },
} as const satisfies Record<string, { mime: string; libelle: string }>;

export type ExtensionFichier = keyof typeof TYPES_FICHIER;
export type MimeFichier = (typeof TYPES_FICHIER)[ExtensionFichier]["mime"];

/** Valeur de l'attribut `accept` d'un champ de fichier. */
export const ACCEPT_FICHIER = Object.keys(TYPES_FICHIER)
  .map((extension) => `.${extension}`)
  .join(",");

export function estMimeAdmis(mime: string): mime is MimeFichier {
  return Object.values(TYPES_FICHIER).some((type) => type.mime === mime);
}

/** Libellé d'un type enregistré en base. */
export function libelleTypeFichier(mime: string): string {
  return Object.values(TYPES_FICHIER).find((type) => type.mime === mime)?.libelle ?? "Fichier";
}

/** Extension admise d'un nom de fichier, ou `null`. Seule la dernière compte. */
export function extensionAdmise(nom: string): ExtensionFichier | null {
  const extension = /\.([a-z0-9]+)$/i.exec(nom.trim())?.[1].toLowerCase() ?? "";
  return Object.hasOwn(TYPES_FICHIER, extension) ? (extension as ExtensionFichier) : null;
}
