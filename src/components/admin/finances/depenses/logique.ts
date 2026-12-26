// Logique d’affichage des dépenses : filtres, parcours d’approbation, raisons de refus.
// Module pur, testé par tests/admin/finances/depenses.test.ts.
import { formatDateHeure } from "@/components/admin/format";
import {
  construireLien,
  lireChoix,
  lireTexte,
  type ParametresUrl,
} from "@/components/admin/url";
import { formatFCFA } from "@/lib/format";
import type { VueDepense } from "@/server/projet/budget/lectures";
import { estJour } from "@/server/projet/dates";
import type { Profil } from "@/server/projet/droits";
import { estCommission } from "@/server/projet/referentiel";

import { ETATS_DEPENSE, etatDepense, type EtatDepense } from "../etat";

export const CHEMIN_DEPENSES = "/admin/finances/depenses";
export const lienDepense = (id: string) =>
  `${CHEMIN_DEPENSES}/${encodeURIComponent(id)}`;

const IDENTIFIANT = /^[A-Za-z0-9_-]{1,64}$/;
export const estIdentifiant = (valeur: unknown): valeur is string =>
  typeof valeur === "string" && IDENTIFIANT.test(valeur);

// --- Filtres de la liste (adresse : identifiants, états et dates seulement) ---

export interface Filtres {
  commission: string;
  ligne: string;
  etat: EtatDepense | "";
  du: string;
  au: string;
  auteur: string;
  /** « À approuver par moi ». */
  aMoi: boolean;
}

export function lireFiltres(parametres: ParametresUrl): Filtres {
  const identifiant = (cle: string) => {
    const texte = lireTexte(parametres, cle);
    return estIdentifiant(texte) ? texte : "";
  };
  const jour = (cle: string) => {
    const texte = lireTexte(parametres, cle);
    return estJour(texte) ? texte : "";
  };
  const commission = lireTexte(parametres, "commission");
  return {
    commission: estCommission(commission) ? commission : "",
    ligne: identifiant("ligne"),
    etat: lireChoix(parametres, "etat", ETATS_DEPENSE) ?? "",
    du: jour("du"),
    au: jour("au"),
    auteur: identifiant("auteur"),
    aMoi: lireTexte(parametres, "approuver") === "moi",
  };
}

export function lienListeDepenses(filtres: Partial<Filtres>, page = 1): string {
  const { aMoi, ...reste } = filtres;
  return construireLien(CHEMIN_DEPENSES, {
    ...reste,
    approuver: aMoi ? "moi" : "",
    page,
  });
}

export function nombreFiltres({ aMoi, ...reste }: Filtres): number {
  return Object.values(reste).filter(Boolean).length + Number(aMoi);
}

type Filtrable = Pick<
  VueDepense,
  | "commission"
  | "ligneId"
  | "date"
  | "saisiePar"
  | "annulation"
  | "statut"
  | "valideeLe"
  | "administrateurRequis"
  | "droits"
>;

export function filtrerDepenses<T extends Filtrable>(
  depenses: readonly T[],
  f: Filtres,
): T[] {
  return depenses.filter(
    (depense) =>
      (!f.commission || depense.commission === f.commission) &&
      (!f.ligne || depense.ligneId === f.ligne) &&
      (!f.etat || etatDepense(depense) === f.etat) &&
      (!f.du || depense.date >= f.du) &&
      (!f.au || depense.date <= f.au) &&
      (!f.auteur || depense.saisiePar.id === f.auteur) &&
      (!f.aMoi || depense.droits.valider),
  );
}

/** Auteurs présents dans les dépenses lues, par nom. */
export function auteursDe(depenses: readonly Pick<VueDepense, "saisiePar">[]) {
  const auteurs = new Map(
    depenses.map(({ saisiePar }) => [saisiePar.id, saisiePar.nom]),
  );
  return [...auteurs]
    .map(([valeur, libelle]) => ({ valeur, libelle }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

// --- Approbation ---

/** Attend encore au moins une approbation. */
export function attendApprobation(
  depense: Pick<VueDepense, "annulation" | "statut" | "valideeLe">,
): boolean {
  return (
    !depense.annulation && !depense.valideeLe && depense.statut === "ENGAGEE"
  );
}

export function approbationsEnCours(depense: Pick<VueDepense, "approbations">) {
  return depense.approbations.filter(({ annuleeLe }) => !annuleeLe);
}

/** Pourquoi ce compte ne peut pas approuver ; `null` : il le peut, ou rien n’est attendu. */
export function raisonNonApprobation(
  depense: Pick<
    VueDepense,
    | "annulation"
    | "statut"
    | "valideeLe"
    | "saisiePar"
    | "modifieePar"
    | "approbations"
    | "administrateurRequis"
    | "droits"
  >,
  profil: Pick<Profil, "id" | "role" | "tresorerie">,
): string | null {
  if (!attendApprobation(depense) || depense.droits.valider) return null;
  const modifiee =
    "Vous avez modifié cette dépense ou changé un justificatif\u00A0: un autre compte habilité doit l’approuver.";
  if (depense.saisiePar.id === profil.id) {
    return "Vous avez saisi cette dépense\u00A0: un autre compte habilité doit l’approuver.";
  }
  if (depense.modifieePar?.id === profil.id) return modifiee;
  if (
    approbationsEnCours(depense).some(
      ({ approbateur }) => approbateur.id === profil.id,
    )
  ) {
    return "Vous avez déjà approuvé cette dépense\u00A0: un autre compte doit donner la seconde approbation.";
  }
  const administrateur = profil.role === "ADMINISTRATEUR";
  if (!administrateur && !profil.tresorerie) {
    return "Votre compte n’est pas habilité à approuver les dépenses\u00A0: c’est le rôle de la trésorerie et des administrateurs.";
  }
  if (depense.administrateurRequis && !administrateur) {
    return "La seconde approbation de cette dépense est réservée à un administrateur.";
  }
  // Seule cause restante : une modification plus ancienne que la dernière.
  return modifiee;
}

export interface Parcours {
  /** « Seconde approbation requise : … » */
  seconde: string;
  /** En attente de qui ; `null` quand plus rien n’est attendu. */
  attente: string | null;
  /** Approbations en cours et annulées, de la plus ancienne à la plus récente. */
  etapes: { texte: string; annulee: boolean }[];
}

export function parcoursApprobation(
  depense: Pick<
    VueDepense,
    | "annulation"
    | "statut"
    | "valideeLe"
    | "approbations"
    | "approbationsRequises"
    | "administrateurRequis"
  >,
  seuilFcfa: number | null,
): Parcours {
  let rang = 0;
  const etapes = depense.approbations.map((a) => {
    if (a.annuleeLe) {
      const par = a.annuleePar ? ` par ${a.annuleePar.nom}` : "";
      return {
        texte: `Approbation par ${a.approbateur.nom} le ${formatDateHeure(a.le)}, annulée le ${formatDateHeure(a.annuleeLe)}${par} parce que la dépense a changé ensuite.`,
        annulee: true,
      };
    }
    rang += 1;
    return {
      texte: `${rang === 1 ? "Première" : "Seconde"} approbation par ${a.approbateur.nom} le ${formatDateHeure(a.le)}.`,
      annulee: false,
    };
  });

  const double = depense.approbationsRequises > 1;
  const seuil = seuilFcfa === null ? null : formatFCFA(seuilFcfa);
  let seconde: string;
  if (depense.annulation) seconde = "Aucune approbation n’est plus attendue.";
  else if (depense.valideeLe || depense.statut === "PAYEE") {
    seconde = double
      ? "Seconde approbation requise\u00A0: oui, elle a été donnée."
      : "Seconde approbation requise\u00A0: non.";
  } else if (double) {
    seconde = `Seconde approbation requise\u00A0: oui, le montant dépasse le seuil de ${seuil}.`;
  } else {
    seconde = seuil
      ? `Seconde approbation requise\u00A0: non, le montant ne dépasse pas le seuil de ${seuil}.`
      : "Seconde approbation requise\u00A0: non, aucun seuil n’est défini.";
  }

  let attente: string | null = null;
  if (attendApprobation(depense)) {
    if (depense.administrateurRequis) {
      attente =
        "En attente d’un administrateur différent du premier approbateur.";
    } else if (rang > 0) {
      // Seuil relevé depuis la première approbation : il en faut tout de même une nouvelle.
      attente =
        "En attente d’une approbation d’un compte de la trésorerie ou d’un administrateur qui ne l’a pas encore approuvée.";
    } else {
      attente =
        "En attente d’une approbation de la trésorerie ou d’un administrateur.";
    }
  }
  return { seconde, attente, etapes };
}

/** Avertissement à montrer AVANT de modifier la dépense ou ses justificatifs. */
export function avertissementModification(
  depense: Pick<VueDepense, "approbations">,
): string | null {
  const enCours = approbationsEnCours(depense);
  if (enCours.length === 0) return null;
  const noms = enCours.map(({ approbateur }) => approbateur.nom).join(" et ");
  return `Cette dépense a une approbation en cours (${noms}). Toute modification d’un champ, et tout ajout ou retrait d’un justificatif, l’annule\u00A0: il faudra approuver à nouveau.`;
}

/** Ce que le compte a lu avant de confirmer : une différence suspend l’approbation. */
export function empreinteDepense(
  depense: Pick<
    VueDepense,
    "montantFcfa" | "ligneId" | "libelle" | "date" | "beneficiaire"
  >,
  pieces: readonly { id: string }[],
): string {
  const { montantFcfa, ligneId, libelle, date, beneficiaire } = depense;
  return JSON.stringify([
    montantFcfa,
    ligneId,
    libelle,
    date,
    beneficiaire,
    pieces.map(({ id }) => id),
  ]);
}
