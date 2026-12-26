// Formatage des montants et nombres entiers pour le site (francophone, FCFA).
// Pas de toLocaleString ni d'Intl : le séparateur de milliers est fixé ici
// (espace fine insécable U+202F) et le découpage se fait par expression régulière.

const SEPARATEUR_MILLIERS = "\u202F";
const ESPACE_INSECABLE = "\u00A0";

function verifierEntier(n: number): void {
  if (!Number.isInteger(n)) {
    throw new RangeError(`Valeur entière attendue, reçu : ${String(n)}`);
  }
}

/**
 * Formate un entier avec un séparateur de milliers.
 * Ex. 70000 -> "70\u202F000"
 */
export function formatNombre(n: number): string {
  verifierEntier(n);
  // BigInt évite la notation exponentielle pour les très grands entiers.
  const chiffres = BigInt(Math.abs(n)).toString();
  const groupes = chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, SEPARATEUR_MILLIERS);
  return n < 0 ? `-${groupes}` : groupes;
}

/**
 * Formate un montant en francs CFA.
 * Ex. 70000 -> "70\u202F000\u00A0FCFA"
 */
export function formatFCFA(montant: number): string {
  verifierEntier(montant);
  return `${formatNombre(montant)}${ESPACE_INSECABLE}FCFA`;
}
