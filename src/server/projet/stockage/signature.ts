// Contrôle du contenu réel d'un fichier. Ni le type annoncé par le navigateur ni
// l'extension ne prouvent quoi que ce soit : le contenu doit correspondre à l'extension.
//
// Ce n'est pas un antivirus. Un fichier admis peut rester piégé pour le logiciel qui
// l'ouvre : d'où le téléchargement en pièce jointe, jamais affiché par le site.
import { TYPES_FICHIER, type ExtensionFichier } from "./types";
import { lireArchive, type Archive } from "./zip";

const commencePar = (contenu: Buffer, octets: number[] | string, position = 0) => {
  const attendu = Buffer.from(octets as string, "latin1");
  return contenu.subarray(position, position + attendu.length).equals(attendu);
};

function estPdf(contenu: Buffer): boolean {
  // Le marqueur de fin peut être suivi de quelques octets ; son absence trahit un fichier
  // tronqué ou un autre format qui n'emprunte que l'en-tête.
  return (
    /^%PDF-[12]\.\d/.test(contenu.toString("latin1", 0, 8)) &&
    contenu.subarray(-4096).includes("%%EOF")
  );
}

const estJpeg = (contenu: Buffer) => commencePar(contenu, [0xff, 0xd8, 0xff]);

const estPng = (contenu: Buffer) =>
  commencePar(contenu, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
  commencePar(contenu, "IHDR", 12);

const estWebp = (contenu: Buffer) =>
  commencePar(contenu, "RIFF") && commencePar(contenu, "WEBPVP8", 8);

/** Texte UTF-8, ou Windows-1252 comme les CSV d'Excel : aucun octet de contrôle. */
function estTexte(contenu: Buffer): boolean {
  // Un PDF peut être entièrement lisible : il doit garder son extension.
  if (commencePar(contenu, "%PDF-")) return false;
  return !contenu.some(
    (octet) =>
      (octet < 0x20 && octet !== 0x09 && octet !== 0x0a && octet !== 0x0d && octet !== 0x0c) ||
      octet === 0x7f,
  );
}

const PARTIE_OOXML = {
  docx: "word/document.xml",
  xlsx: "xl/workbook.xml",
  pptx: "ppt/presentation.xml",
} as const;

/** Un ZIP dont le manifeste déclare le document principal attendu, sans macro. */
function estOoxml(archive: Archive, extension: keyof typeof PARTIE_OOXML): boolean {
  const manifeste = archive.lire("[Content_Types].xml")?.toString("utf8");
  return (
    manifeste !== undefined &&
    archive.noms.includes("_rels/.rels") &&
    archive.noms.includes(PARTIE_OOXML[extension]) &&
    manifeste.includes(`"${TYPES_FICHIER[extension].mime}.main+xml"`) &&
    !/macroEnabled|vbaProject/i.test(manifeste) &&
    !archive.noms.some((nom) => /vbaProject|vbaData/i.test(nom))
  );
}

/** Le format OpenDocument impose une première entrée `mimetype`, non compressée. */
function estOpenDocument(archive: Archive, mime: string): boolean {
  return (
    archive.premiere.nom === "mimetype" &&
    !archive.premiere.compressee &&
    archive.lire("mimetype")?.toString("latin1") === mime &&
    archive.noms.includes("content.xml") &&
    archive.noms.includes("META-INF/manifest.xml") &&
    // Macros OpenDocument.
    !archive.noms.some((nom) => /^(?:Basic|Scripts)\//i.test(nom))
  );
}

/** Vrai si le contenu est bien du type annoncé par l'extension. */
export function contenuConforme(contenu: Buffer, extension: ExtensionFichier): boolean {
  switch (extension) {
    case "pdf":
      return estPdf(contenu);
    case "jpg":
    case "jpeg":
      return estJpeg(contenu);
    case "png":
      return estPng(contenu);
    case "webp":
      return estWebp(contenu);
    case "txt":
    case "csv":
      return estTexte(contenu);
    case "docx":
    case "xlsx":
    case "pptx": {
      const archive = lireArchive(contenu);
      return archive !== null && estOoxml(archive, extension);
    }
    case "odt":
    case "ods":
    case "odp": {
      const archive = lireArchive(contenu);
      return archive !== null && estOpenDocument(archive, TYPES_FICHIER[extension].mime);
    }
  }
}
