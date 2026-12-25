// Jours du calendrier, en texte « AAAA-MM-JJ », et échéances des jalons. Module pur.
//
// Aucun objet `Date` ne sort d'ici : un jour n'a ni heure ni fuseau, et deux jours se
// comparent directement (`a < b`). Une échéance de jalon au MOIS vaut « AAAA-MM » : ne
// la comparez pas à un jour, passez par `bornesEcheance`.
import type { PrecisionEcheance } from "./constantes";

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const enJour = (date: Date) => date.toISOString().slice(0, 10);
const enDate = (jour: string) => new Date(`${jour}T00:00:00Z`);

/** Jour courant à Abidjan (UTC toute l'année). */
export function aujourdhui(maintenant: Date = new Date()): string {
  return enJour(maintenant);
}

/** Vrai si le texte est un jour qui existe (refuse « 2027-02-29 »). */
export function estJour(valeur: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return false;
  const date = enDate(valeur);
  return !Number.isNaN(date.getTime()) && enJour(date) === valeur;
}

export function estMois(valeur: string): boolean {
  return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(valeur);
}

export function ajouterJours(jour: string, nombre: number): string {
  const date = enDate(jour);
  date.setUTCDate(date.getUTCDate() + nombre);
  return enJour(date);
}

/** Nombre de jours de `debut` à `fin` ; négatif si `fin` précède `debut`. */
export function joursEntre(debut: string, fin: string): number {
  return Math.round((enDate(fin).getTime() - enDate(debut).getTime()) / 86_400_000);
}

/** « 2027-03-01 » donne « 1er mars 2027 ». */
export function formaterJour(jour: string): string {
  const quantieme = Number(jour.slice(8, 10));
  return `${quantieme === 1 ? "1er" : quantieme} ${formaterMois(jour)}`;
}

/** « 2028-02 » (ou un jour de ce mois) donne « février 2028 ». */
export function formaterMois(mois: string): string {
  return `${MOIS[Number(mois.slice(5, 7)) - 1]} ${mois.slice(0, 4)}`;
}

/** Colonnes d'échéance d'un jalon. */
export interface EcheanceJalon {
  precision: PrecisionEcheance;
  echeance: string | null;
  periode: string | null;
}

/** Premier et dernier jour possibles, ou `null` sans date. Calcul seulement : à ne pas afficher. */
export function bornesEcheance({
  precision,
  echeance,
}: Pick<EcheanceJalon, "precision" | "echeance">): { debut: string; fin: string } | null {
  if (precision === "SANS_DATE" || !echeance) return null;
  if (precision === "JOUR") return { debut: echeance, fin: echeance };
  const debut = `${echeance}-01`;
  const moisSuivant = ajouterJours(debut, 31).slice(0, 7);
  return { debut, fin: ajouterJours(`${moisSuivant}-01`, -1) };
}

/** Échéance à afficher : « 28 janvier 2027 », « février 2028 » ou « J+15 ». */
export function libelleEcheance({ precision, echeance, periode }: EcheanceJalon): string {
  if (precision === "SANS_DATE" || !echeance) return periode ?? "";
  return precision === "JOUR" ? formaterJour(echeance) : formaterMois(echeance);
}

/** Vrai si l'échéance est entièrement passée : un mois ne l'est qu'une fois terminé. */
export function echeancePassee(jalon: EcheanceJalon, jour: string = aujourdhui()): boolean {
  const bornes = bornesEcheance(jalon);
  return bornes !== null && bornes.fin < jour;
}

/** Vrai si l'échéance peut tomber entre deux jours inclus. */
export function echeanceEntre(jalon: EcheanceJalon, du: string, au: string): boolean {
  const bornes = bornesEcheance(jalon);
  return bornes !== null && bornes.debut <= au && bornes.fin >= du;
}

/** Ordre chronologique, un jour avant le mois qui le contient ; sans date en dernier. */
export function comparerEcheances(a: EcheanceJalon, b: EcheanceJalon): number {
  const [x, y] = [bornesEcheance(a), bornesEcheance(b)];
  if (!x || !y) return Number(!x) - Number(!y);
  return x.fin.localeCompare(y.fin) || y.debut.localeCompare(x.debut);
}
