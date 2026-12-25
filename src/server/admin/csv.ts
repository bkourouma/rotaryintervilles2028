// CSV pour Excel en français : point-virgule, CRLF, BOM UTF-8.

export type Cellule = string | number | boolean | null | undefined;

const BOM = "\uFEFF";

// Début de cellule qu'un tableur peut interpréter comme une formule, variantes
// pleine chasse comprises.
const DEBUT_DE_FORMULE = /^\s*[=+\-@＝＋－＠]|^ *[\t\r\n]/;

export function celluleCsv(valeur: Cellule): string {
  if (valeur === null || valeur === undefined) return "";
  if (typeof valeur === "number") return String(valeur);
  if (typeof valeur === "boolean") return valeur ? "Oui" : "Non";
  const texte = DEBUT_DE_FORMULE.test(valeur) ? `'${valeur}` : valeur;
  return `"${texte.replaceAll('"', '""')}"`;
}

// Indicatifs pays de l'UIT à un ou deux chiffres ; tous les autres en ont trois.
const INDICATIF =
  /^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})(\d+)$/;

/**
 * `+2250700000002` devient `(+225) 07 00 00 00 02`, `+33600000000` devient
 * `(+33) 600000000` : ni nombre ni formule pour Excel, sans apostrophe visible.
 */
export function telephoneCsv(telephone: string): string {
  const resultat = /^\+225(\d{10})$/.exec(telephone);
  if (!resultat) {
    const etranger = INDICATIF.exec(telephone);
    if (etranger) return `(+${etranger[1]}) ${etranger[2]}`;
    return /^\d+$/.test(telephone) ? `'${telephone}` : telephone;
  }
  return `(+225) ${resultat[1].match(/\d{2}/g)!.join(" ")}`;
}

/** Date et heure d'Abidjan (UTC toute l'année). */
export function dateCsv(date: Date | null): string {
  if (!date) return "";
  const [jour, heure] = date.toISOString().split("T");
  return `${jour.split("-").reverse().join("/")} ${heure.slice(0, 5)}`;
}

export function composerCsv(entetes: string[], lignes: Cellule[][]): string {
  return (
    BOM +
    [entetes, ...lignes].map((ligne) => ligne.map(celluleCsv).join(";") + "\r\n").join("")
  );
}
