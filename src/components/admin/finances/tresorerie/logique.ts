// Logique d’affichage de la trésorerie. Tous les montants viennent du serveur : ici on ne fait que
// les ranger en lignes et mesurer les barres du graphique. Module pur.
import { lireTexte, type ParametresUrl } from "@/components/admin/url";
import type { Tresorerie } from "@/server/budget/rapports/lectures";

import type { GroupeMontants, LigneMontants } from "../rapports/presentation";

export const CHEMIN_TRESORERIE = "/admin/finances/tresorerie";

const MOIS = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** « mars 2027 », à partir d’un mois « AAAA-MM ». */
export function libelleMois(mois: string): string {
  return MOIS.format(new Date(`${mois}-01T00:00:00Z`)).replace(" ", "\u00A0");
}

export function libellePeriodeMois({ du, au }: Pick<Tresorerie, "du" | "au">): string {
  return du === au
    ? `Sur le mois de ${libelleMois(du)}.`
    : `De ${libelleMois(du)} à ${libelleMois(au)}.`;
}

/**
 * Période demandée par l’adresse (des mois seulement, ni montant ni donnée personnelle). La
 * validité est jugée par le serveur, qui répond par un message.
 */
export function lirePeriode(parametres: ParametresUrl): { du: string; au: string } {
  return { du: lireTexte(parametres, "du", 7), au: lireTexte(parametres, "au", 7) };
}

/** Aucune somme à montrer, sur toute la période ni avant elle. */
export function sansOperation(t: Tresorerie): boolean {
  return (
    t.soldeOuvertureFcfa === 0 &&
    t.soldeClotureFcfa === 0 &&
    t.totalEncaissementsFcfa === 0 &&
    t.totalDecaissementsFcfa === 0
  );
}

export interface BarresMois {
  mois: string;
  libelle: string;
  /** Longueur des barres, en pourcentage de la plus grande de la période. */
  encaissements: number;
  decaissements: number;
}

export function barres({ mois }: Pick<Tresorerie, "mois">): BarresMois[] {
  const maximum = Math.max(
    0,
    ...mois.flatMap((m) => [m.encaissementsFcfa, m.decaissementsFcfa]),
  );
  const part = (valeur: number) =>
    maximum === 0 || valeur <= 0 ? 0 : Math.round((valeur / maximum) * 1000) / 10;
  return mois.map((m) => ({
    mois: m.mois,
    libelle: libelleMois(m.mois),
    encaissements: part(m.encaissementsFcfa),
    decaissements: part(m.decaissementsFcfa),
  }));
}

export const COLONNES_TRESORERIE = [
  "Mois",
  "Encaissements",
  "Décaissements",
  "Solde cumulé",
] as const;

const montant = (montantFcfa: number) => ({ montantFcfa });

/** Le solde d’ouverture en tête, puis un mois par ligne. */
export function groupesTresorerie(t: Tresorerie): GroupeMontants[] {
  return [
    {
      cle: "ouverture",
      libelle: "Solde d’ouverture",
      cellules: [null, null, montant(t.soldeOuvertureFcfa)],
      lignes: t.mois.map((m) => ({
        cle: m.mois,
        libelle: libelleMois(m.mois),
        cellules: [
          montant(m.encaissementsFcfa),
          montant(m.decaissementsFcfa),
          montant(m.soldeFcfa),
        ],
      })),
    },
  ];
}

export function totalTresorerie(t: Tresorerie): LigneMontants {
  return {
    cle: "total",
    libelle: "Total de la période",
    cellules: [
      montant(t.totalEncaissementsFcfa),
      montant(t.totalDecaissementsFcfa),
      montant(t.soldeClotureFcfa),
    ],
  };
}
