// Mise en forme de l’espace du comité. Montants : voir aussi `src/lib/format.ts`.
import {
  LIBELLES_MOYEN_PAIEMENT,
  type MoyenPaiement,
  MOYENS_PAIEMENT,
} from "@/server/validation/constantes";

const INSECABLE = "\u00A0";
// Les heures sont celles de Daloa, quel que soit le réglage du serveur ou de l’appareil.
export const FUSEAU = "Africa/Abidjan";

const decoupage = new Intl.DateTimeFormat("fr-FR", {
  timeZone: FUSEAU,
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parties(date: Date) {
  const lues = Object.fromEntries(
    decoupage.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return { ...lues, day: lues.day === "1" ? "1er" : lues.day } as Record<
    "day" | "month" | "year" | "hour" | "minute",
    string
  >;
}

/** « 3 mars 2027 » */
export function formatDate(date: Date): string {
  const { day, month, year } = parties(date);
  return `${day}${INSECABLE}${month} ${year}`;
}

/** « 3 mars 2027 à 14 h 05 » */
export function formatDateHeure(date: Date): string {
  const { hour, minute } = parties(date);
  return `${formatDate(date)} à${INSECABLE}${hour}${INSECABLE}h${INSECABLE}${minute}`;
}

/** Indicatifs d’un ou deux chiffres (UIT, E.164) ; tous les autres en comptent trois. */
const INDICATIF =
  /^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})(\d{4,})$/;

/**
 * Numéro enregistré (E.164), groupé pour la lecture : indicatif, puis chiffres par deux. Un
 * nombre impair de chiffres commence par un groupe de trois, ou d’un seul en France.
 * Affichage seulement : le lien `tel:` garde le numéro enregistré.
 */
export function formatTelephone(numero: string): string {
  const [, indicatif, local] = INDICATIF.exec(numero) ?? [];
  if (!indicatif || !local) return numero;
  const groupes =
    indicatif === "1" && local.length === 10
      ? [local.slice(0, 3), local.slice(3, 6), local.slice(6)]
      : grouperParDeux(local, indicatif === "33" ? 1 : 3);
  return [`+${indicatif}`, ...groupes].join(INSECABLE);
}

function grouperParDeux(chiffres: string, premierSiImpair: 1 | 3): string[] {
  const debut = chiffres.length % 2 === 0 ? 0 : premierSiImpair;
  const suite = chiffres.slice(debut).match(/\d{2}/g) ?? [];
  return debut ? [chiffres.slice(0, debut), ...suite] : suite;
}

/** Moyen déclaré ; à défaut, la nature du paiement, sans nommer le prestataire. */
export function formatMoyen(moyen: string | null, prestataire: string): string {
  const connu = MOYENS_PAIEMENT.find((valeur): valeur is MoyenPaiement => valeur === moyen);
  if (connu) return LIBELLES_MOYEN_PAIEMENT[connu];
  if (prestataire === "DECLARE") return "Non précisé";
  return prestataire === "SIMULATION" ? "Paiement simulé (essai)" : "Paiement en ligne";
}

/** Apostrophes typographiques pour les textes du moteur, écrits avec l’apostrophe droite. */
export function apostrophes(texte: string): string {
  return texte.replace(/'/g, "’");
}

/**
 * Texte venu du moteur (motifs, journal, messages) avant affichage : la plateforme de
 * paiement n’est jamais nommée, et les apostrophes deviennent typographiques.
 */
export function neutraliser(texte: string): string {
  const neutre = texte
    .replace(/\b(?:le )?(?:cinet ?pay|pay ?secure ?hub)\b/gi, "le prestataire")
    .replace(/(^|[.!?]\s+)le prestataire/g, "$1Le prestataire");
  return apostrophes(neutre);
}

/** « 1 paiement », « 12 paiements » ; zéro prend le singulier, comme en français. */
export function accorder(nombre: number, singulier: string, pluriel = `${singulier}s`): string {
  return `${nombre}${INSECABLE}${nombre < 2 ? singulier : pluriel}`;
}
