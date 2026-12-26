// Mise en forme de la gestion de projet. Module pur. Les jours sont des textes « AAAA-MM-JJ » ;
// `jour` désigne toujours aujourd’hui (`aujourdhui()` de `@/server/projet/dates`).
import { ajouterJours, formaterJour, joursEntre } from "@/server/projet/dates";

import { accorder } from "../../format";

export { accorder, formatDate, formatDateHeure } from "../../format";

const SEMAINE = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const rangDuJour = (jour: string) => new Date(`${jour}T00:00:00Z`).getUTCDay();

/** « 1er mars 2027 » */
export function jourEnLettres(jour: string): string {
  return formaterJour(jour).replace(" ", "\u00A0");
}

/** « lundi 1er mars 2027 » */
export function jourAvecSemaine(jour: string): string {
  return `${SEMAINE[rangDuJour(jour)]} ${jourEnLettres(jour)}`;
}

/** Nombre de jours de retard, 0 si l’échéance n’est pas passée. Ignore le statut. */
export function joursDeRetard(echeance: string | null, jour: string): number {
  return echeance && echeance < jour ? joursEntre(echeance, jour) : 0;
}

/** « En retard de 3 jours », ou `null`. Ne l’afficher que pour un objet encore ouvert. */
export function texteRetard(echeance: string | null, jour: string): string | null {
  const jours = joursDeRetard(echeance, jour);
  return jours > 0 ? `En retard de ${accorder(jours, "jour")}` : null;
}

/** « Échéance aujourd’hui », « Échéance demain », « Échéance le lundi … », « Sans échéance ». */
export function texteEcheance(echeance: string | null, jour: string): string {
  if (!echeance) return "Sans échéance";
  if (echeance === jour) return "Échéance aujourd’hui";
  if (echeance === ajouterJours(jour, 1)) return "Échéance demain";
  return `Échéance le ${jourAvecSemaine(echeance)}`;
}

/** Dimanche de la semaine de `jour`, lui compris. */
export function finDeSemaine(jour: string): string {
  return ajouterJours(jour, (7 - rangDuJour(jour)) % 7);
}

export const PERIODES = ["retard", "semaine", "ensuite", "sans"] as const;
export type Periode = (typeof PERIODES)[number];
export const LIBELLES_PERIODE: Record<Periode, string> = {
  retard: "En retard",
  semaine: "Cette semaine",
  ensuite: "Ensuite",
  sans: "Sans échéance",
};

/** Classement d’une activité OUVERTE par son échéance. */
export function periodeDe(echeance: string | null, jour: string): Periode {
  if (!echeance) return "sans";
  if (echeance < jour) return "retard";
  return echeance <= finDeSemaine(jour) ? "semaine" : "ensuite";
}

/** « Nom A, Nom B et 2 autres » ; vide si la liste l’est. */
export function listerNoms(noms: readonly string[], maximum = Infinity): string {
  if (noms.length === 0) return "";
  const reste = noms.length - maximum;
  const montres = reste > 0 ? [...noms.slice(0, maximum), accorder(reste, "autre")] : [...noms];
  const dernier = montres.pop() as string;
  return montres.length ? `${montres.join(", ")} et ${dernier}` : dernier;
}
