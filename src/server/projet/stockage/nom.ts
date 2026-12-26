// Nom d'origine d'un fichier : gardé pour l'affichage et le téléchargement, jamais utilisé
// comme chemin sur le serveur. Module pur.

export const LONGUEUR_MAX_NOM = 120;

const RESERVES_WINDOWS = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * Rend un nom sûr à afficher et à enregistrer sur le poste de l'utilisateur : dernier
 * segment seulement, sans caractère de contrôle ni d'inversion du sens de lecture (qui
 * déguisent une extension), sans caractère interdit sous Windows, longueur bornée,
 * extension conservée.
 */
export function assainirNom(nom: string): string {
  const propre = nom
    .toWellFormed()
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\uFFFD]/gu, "")
    .replace(/^.*[/\\]/, "")
    .replace(/[<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "");

  const point = propre.lastIndexOf(".");
  const extension = point > 0 ? propre.slice(point) : "";
  const base = (point > 0 ? propre.slice(0, point) : propre).trim();
  // Par points de code : ne pas couper un caractère en deux.
  const court = [...base].slice(0, LONGUEUR_MAX_NOM - extension.length).join("").trim();
  // Windows réserve « nul.pdf » comme « nul », et « con.x.pdf » comme « con ».
  const reserve = RESERVES_WINDOWS.test(court.split(".")[0].trim());
  return `${reserve ? "_" : ""}${court || "document"}${extension}`;
}
