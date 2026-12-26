// Mois et semaines du calendrier. Module pur ; jours « AAAA-MM-JJ », mois « AAAA-MM ».
import { estClos } from "@/server/projet/constantes";
import { ajouterJours, formaterMois, joursEntre } from "@/server/projet/dates";
import type { VueReunion } from "@/server/projet/lectures/calendrier";
import type { ResumeActivite, VueJalon } from "@/server/projet/lectures/vues";
import { dateSchema, moisSchema } from "@/server/projet/validation/commun";

import { lireTexte, type ParametresUrl } from "../../url";
import { accorder, jourEnLettres } from "../socle/formats";

// Bornes du moteur (années 2020 à 2040).
const PREMIER_JOUR = "2020-01-01";
const DERNIER_JOUR = "2040-12-31";
// Un lundi, pour situer les autres.
const LUNDI = "2020-01-06";

export const moisDe = (jour: string) => jour.slice(0, 7);

/** Lundi de la semaine de `jour`. */
export function lundiDe(jour: string): string {
  const ecart = joursEntre(LUNDI, jour) % 7;
  return ajouterJours(jour, -((ecart + 7) % 7));
}

/** Les sept jours à partir de `lundi`. */
export function joursDeSemaine(lundi: string): string[] {
  return Array.from({ length: 7 }, (_, rang) => ajouterJours(lundi, rang));
}

/** Semaines entières, du lundi au dimanche, qui couvrent le mois. */
export function grilleDuMois(mois: string): string[][] {
  const semaines: string[][] = [];
  for (
    let lundi = lundiDe(`${mois}-01`);
    moisDe(lundi) <= mois;
    lundi = ajouterJours(lundi, 7)
  ) {
    semaines.push(joursDeSemaine(lundi));
  }
  return semaines;
}

export interface Cadre {
  mois: string;
  /** Lundi de la semaine montrée ; elle touche toujours le mois. */
  semaine: string;
  /** Intervalle à lire : la grille du mois, dans les bornes du moteur. */
  du: string;
  au: string;
}

/**
 * Mois et semaine montrés, d’après l’adresse. Une valeur invalide est ignorée ; une semaine
 * hors du mois demandé aussi. Sans rien : aujourd’hui.
 */
export function lireCadre(parametres: ParametresUrl, jour: string): Cadre {
  const moisLu = moisSchema.safeParse(lireTexte(parametres, "mois")).data;
  const semaineLue = dateSchema.safeParse(lireTexte(parametres, "semaine")).data;
  const demandee = semaineLue && lundiDe(semaineLue);

  // Une semaine à cheval appartient au mois de son jeudi, qui y a le plus de jours.
  const mois = moisLu ?? moisDe(demandee ? ajouterJours(demandee, 3) : jour);
  const grille = grilleDuMois(mois);
  const montree =
    demandee && grille.some(([lundi]) => lundi === demandee)
      ? demandee
      : lundiDe(moisDe(jour) === mois ? jour : `${mois}-01`);

  const [debut, fin] = [grille[0][0], grille[grille.length - 1][6]];
  return {
    mois,
    semaine: montree,
    du: debut < PREMIER_JOUR ? PREMIER_JOUR : debut,
    au: fin > DERNIER_JOUR ? DERNIER_JOUR : fin,
  };
}

/** Mois voisin, ou `null` hors des années admises. */
export function moisVoisin(mois: string, sens: 1 | -1): string | null {
  const voisin = moisDe(
    sens === 1 ? ajouterJours(`${mois}-01`, 31) : ajouterJours(`${mois}-01`, -1),
  );
  return voisin < moisDe(PREMIER_JOUR) || voisin > moisDe(DERNIER_JOUR) ? null : voisin;
}

/** Lundi voisin, ou `null` hors des années admises. */
export function semaineVoisine(lundi: string, sens: 1 | -1): string | null {
  const voisin = ajouterJours(lundi, 7 * sens);
  return voisin < PREMIER_JOUR || ajouterJours(voisin, 6) > DERNIER_JOUR ? null : voisin;
}

/** « Mars 2027 » */
export function titreMois(mois: string): string {
  const texte = formaterMois(mois);
  return texte[0].toUpperCase() + texte.slice(1);
}

/** « Semaine du 1er au 7 mars 2027 », « … du 29 mars au 4 avril 2027 ». */
export function titreSemaine(lundi: string): string {
  const dimanche = ajouterJours(lundi, 6);
  let debut = jourEnLettres(lundi);
  if (lundi.slice(0, 4) === dimanche.slice(0, 4)) debut = debut.slice(0, -5);
  if (moisDe(lundi) === moisDe(dimanche)) debut = debut.split("\u00A0")[0];
  return `Semaine du\u00A0${debut} au\u00A0${jourEnLettres(dimanche)}`;
}

/** Jour où l’activité se place : son échéance, à défaut son début. */
export function jourDe({
  echeance,
  dateDebut,
}: Pick<ResumeActivite, "echeance" | "dateDebut">): string | null {
  return echeance ?? dateDebut;
}

/**
 * Activités qui traversent la semaine et se placent plus tard : on y travaille, mais leur
 * échéance n’y est pas. Les closes n’y ont plus rien à faire.
 */
export function enCoursPendant(
  activites: readonly ResumeActivite[],
  lundi: string,
): ResumeActivite[] {
  const dimanche = ajouterJours(lundi, 6);
  return activites.filter(
    ({ statut, dateDebut, echeance }) =>
      !estClos(statut) &&
      dateDebut !== null &&
      echeance !== null &&
      dateDebut <= dimanche &&
      echeance > dimanche,
  );
}

/** Première échéance ouverte après `jour`, pour ne pas laisser une semaine vide sans suite. */
export function prochaineEcheance(
  activites: readonly ResumeActivite[],
  jour: string,
): string | null {
  const suivantes = activites
    .filter(({ statut }) => !estClos(statut))
    .map(jourDe)
    .filter((lu): lu is string => lu !== null && lu > jour)
    .sort();
  return suivantes[0] ?? null;
}

/** Jalon connu au mois près : il n’a pas de case dans la grille. */
export function estAuMois({ precision }: Pick<VueJalon, "precision">): boolean {
  return precision === "MOIS";
}

/** Contenu d’un jour de la grille ou de la semaine. */
export interface ContenuJour {
  jalons: VueJalon[];
  reunions: VueReunion[];
  activites: ResumeActivite[];
}

/** Classe par jour ce qui en a un. Les jours sans rien n’ont pas d’entrée. */
export function rangerParJour({
  activites,
  jalons,
  reunions,
}: ContenuJour): ReadonlyMap<string, ContenuJour> {
  const jours = new Map<string, ContenuJour>();
  const du = (jour: string) => {
    const contenu = jours.get(jour) ?? { jalons: [], reunions: [], activites: [] };
    jours.set(jour, contenu);
    return contenu;
  };
  for (const jalon of jalons) {
    if (jalon.echeance && !estAuMois(jalon)) du(jalon.echeance).jalons.push(jalon);
  }
  for (const reunion of reunions) du(reunion.date).reunions.push(reunion);
  for (const activite of activites) {
    const jour = jourDe(activite);
    if (jour) du(jour).activites.push(activite);
  }
  return jours;
}

/** « 1 jalon, 2 activités » */
export function compterContenu({ jalons, reunions, activites }: ContenuJour): string {
  return [
    jalons.length && accorder(jalons.length, "jalon"),
    reunions.length && accorder(reunions.length, "réunion"),
    activites.length && accorder(activites.length, "activité"),
  ]
    .filter(Boolean)
    .join(", ");
}
