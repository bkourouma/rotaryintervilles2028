// Contrôle d’un fichier avant l’envoi et textes d’aide. Module pur : le moteur reste seul juge.
import {
  extensionAdmise,
  messageTropGros,
} from "@/server/projet/stockage/types";

export const TYPES_ANNONCES =
  "PDF, images (JPEG, PNG, WebP), Word, Excel et PowerPoint récents (.docx, .xlsx, .pptx), " +
  "OpenDocument, texte et CSV";

export const CONSEIL_FORMATS =
  "Ancien format Office (.doc, .xls, .ppt) ou fichier à macros\u00A0: enregistrez-le en PDF " +
  "ou en format récent. Photo HEIC\u00A0: enregistrez-la en JPEG.";

/**
 * Le conseil de format n’aide que pour un refus de TYPE (`MESSAGES_FICHIER.TYPE_REFUSE` du
 * moteur, apostrophe droite ou typographique) : ni pour un contenu abîmé ou falsifié, ni
 * pour un fichier vide ou trop gros.
 */
export function refusDeType(messages: readonly string[] | undefined): boolean {
  return (
    messages?.some((m) => /^Ce type de fichier n['’]est pas accepté/.test(m)) ??
    false
  );
}

/** « 25 Mo » */
export function tailleEnMo(octets: number): string {
  return `${Math.floor(octets / (1024 * 1024))}\u00A0Mo`;
}

/** « 1,4 Mo », « 320 Ko » */
export function formatTaille(octets: number): string {
  if (octets < 1024) return `${octets}\u00A0octets`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)}\u00A0Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")}\u00A0Mo`;
}

const MACROS = /\.(docm|dotm|xlsm|xlsb|xltm|pptm|potm|ppsm)$/i;
const ANCIENS = /\.(doc|dot|xls|xlt|ppt|pps|pot)$/i;
const HEIC = /\.(heic|heif)$/i;

/** Pourquoi ce fichier serait refusé, et quoi faire ; `null` s’il peut être envoyé. */
export function refusFichier(
  nom: string,
  taille: number,
  tailleMax: number,
): string | null {
  if (ANCIENS.test(nom)) {
    return "Les anciens formats Office (.doc, .xls, .ppt) sont refusés. Enregistrez le fichier en PDF ou en format récent (.docx, .xlsx, .pptx).";
  }
  if (MACROS.test(nom)) {
    return "Les fichiers à macros sont refusés. Enregistrez le fichier en PDF ou sans macros (.docx, .xlsx, .pptx).";
  }
  if (HEIC.test(nom)) {
    return "Les photos HEIC sont refusées. Enregistrez la photo en JPEG, puis choisissez ce nouveau fichier.";
  }
  if (!extensionAdmise(nom)) {
    return `Ce type de fichier n’est pas accepté. Formats admis\u00A0: ${TYPES_ANNONCES}.`;
  }
  if (taille === 0) return "Ce fichier est vide.";
  if (taille > tailleMax) {
    return `${messageTropGros(tailleMax)} Réduisez-le ou découpez-le, puis recommencez.`;
  }
  return null;
}
