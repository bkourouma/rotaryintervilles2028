// Assemble le compte rendu financier à partir des deux calculs, et lui seul : le tableau
// de bord en est un extrait, l'arrêté en est la copie. Module pur.
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
  type CodeFormule,
} from "@/server/validation/constantes";

import { LIBELLES_TYPE_RECETTE_PREVUE, type TypeRecettePrevue } from "../constantes";
import type { Donnees } from "./donnees";
import {
  etatDepenses,
  type CommissionDepenses,
  type DepenseASuivre,
  type SyntheseDepenses,
} from "./depenses";
import { encaissements, type Apport, type Encaissement } from "./recettes";

export interface RecettesRealisees {
  inscriptions: {
    /** Trop-perçu compris. */
    totalFcfa: number;
    parFormule: { formule: CodeFormule; libelle: string; montantFcfa: number }[];
    tropPercuFcfa: number;
  };
  cotisations: { totalFcfa: number };
  sponsoring: {
    totalFcfa: number;
    /** ABSENT pour un compte qui n'est ni administrateur ni habilité « sponsoring ». */
    parEntreprise?: Apport[];
  };
  autres: {
    totalFcfa: number;
    parCategorie: { categorieId: string; libelle: string; montantFcfa: number }[];
  };
  totalFcfa: number;
}

export interface LignePrevuRealise {
  type: TypeRecettePrevue;
  formule: CodeFormule | null;
  categorieId: string | null;
  libelle: string;
  prevuFcfa: number;
  realiseFcfa: number;
  ecartFcfa: number;
  /** En pourcentage entier ; `null` sans prévision. */
  tauxRealisation: number | null;
}

export interface PrevuRealise {
  lignes: LignePrevuRealise[];
  /** Compté dans le réalisé total, mais dans aucune ligne. */
  tropPercuFcfa: number;
  totalPrevuFcfa: number;
  totalRealiseFcfa: number;
  tauxRealisation: number | null;
}

export interface CompteRendu {
  /** Dernier jour pris en compte ; `null` : tout ce qui est enregistré. */
  jusquAu: string | null;
  recettes: RecettesRealisees;
  prevuRealise: PrevuRealise;
  horsTresorerie: {
    apportsEnNature: { totalFcfa: number; parEntreprise?: Apport[] };
    encaisseSurAnnules: { inscriptionsFcfa: number; cotisationsFcfa: number; totalFcfa: number };
  };
  depenses: {
    total: SyntheseDepenses;
    /** Les commissions qui ont au moins une ligne. */
    commissions: CommissionDepenses[];
  };
  /** `totalFcfa` : somme des restes à rembourser. */
  payeesPuisAnnulees: { totalFcfa: number; depenses: DepenseASuivre[] };
  resultat: {
    /** Recettes moins dépenses payées. */
    realiseFcfa: number;
    /** Le même, moins l'engagé qui reste à payer. */
    apresEngagementsFcfa: number;
  };
}

/** Pourcentage entier, `null` si la base est nulle. */
export function taux(montant: number, base: number): number | null {
  return base === 0 ? null : Math.round((montant * 100) / base);
}

const somme = <T>(elements: T[], montant: (e: T) => number) =>
  elements.reduce((s, e) => s + montant(e), 0);

function parEntreprise(liste: Encaissement[]): Apport[] {
  const cumul = new Map<string, Apport>();
  for (const { entreprise, montantFcfa } of liste) {
    if (!entreprise) continue;
    const ligne = cumul.get(entreprise.id) ?? {
      entrepriseId: entreprise.id,
      nom: entreprise.nom,
      montantFcfa: 0,
    };
    ligne.montantFcfa += montantFcfa;
    cumul.set(entreprise.id, ligne);
  }
  return [...cumul.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

function recettesRealisees(donnees: Donnees, liste: Encaissement[]): RecettesRealisees {
  const de = (source: Encaissement["source"]) => liste.filter((e) => e.source === source);
  const total = (elements: Encaissement[]) => somme(elements, (e) => e.montantFcfa);
  const inscriptions = de("INSCRIPTION");
  const autres = de("AUTRE");
  return {
    inscriptions: {
      totalFcfa: total(inscriptions),
      parFormule: CODES_FORMULE.map((formule) => ({
        formule,
        libelle: LIBELLES_CODE_FORMULE[formule],
        montantFcfa: somme(inscriptions, (e) => e.formules?.[formule] ?? 0),
      })),
      tropPercuFcfa: somme(inscriptions, (e) => e.tropPercuFcfa ?? 0),
    },
    cotisations: { totalFcfa: total(de("COTISATION_CLUB")) },
    sponsoring: {
      totalFcfa: total(de("SPONSORING")),
      parEntreprise: parEntreprise(de("SPONSORING")),
    },
    autres: {
      totalFcfa: total(autres),
      parCategorie: donnees.categories
        .map(({ id, libelle }) => ({
          categorieId: id,
          libelle,
          montantFcfa: total(autres.filter((e) => e.categorieId === id)),
        }))
        .filter((c) => c.montantFcfa > 0)
        .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr")),
    },
    totalFcfa: total(liste),
  };
}

function prevuRealise(donnees: Donnees, recettes: RecettesRealisees): PrevuRealise {
  const prevu = (garde: (p: Donnees["previsions"][number]) => boolean) =>
    somme(donnees.previsions.filter(garde), (p) => p.montantPrevuFcfa);
  const ligne = (
    type: TypeRecettePrevue,
    libelle: string,
    prevuFcfa: number,
    realiseFcfa: number,
    cible: Partial<Pick<LignePrevuRealise, "formule" | "categorieId">> = {},
  ): LignePrevuRealise => ({
    type,
    formule: null,
    categorieId: null,
    ...cible,
    libelle,
    prevuFcfa,
    realiseFcfa,
    ecartFcfa: realiseFcfa - prevuFcfa,
    tauxRealisation: taux(realiseFcfa, prevuFcfa),
  });
  const lignes = [
    ...recettes.inscriptions.parFormule.map(({ formule, libelle, montantFcfa }) =>
      ligne(
        "INSCRIPTION",
        libelle,
        prevu((p) => p.type === "INSCRIPTION" && p.formule === formule),
        montantFcfa,
        { formule },
      ),
    ),
    ligne(
      "COTISATION_CLUB",
      LIBELLES_TYPE_RECETTE_PREVUE.COTISATION_CLUB,
      prevu((p) => p.type === "COTISATION_CLUB"),
      recettes.cotisations.totalFcfa,
    ),
    ligne(
      "SPONSORING",
      LIBELLES_TYPE_RECETTE_PREVUE.SPONSORING,
      prevu((p) => p.type === "SPONSORING"),
      recettes.sponsoring.totalFcfa,
    ),
    ...[...donnees.categories]
      .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"))
      .map(({ id, libelle }) =>
        ligne(
          "AUTRE",
          libelle,
          prevu((p) => p.type === "AUTRE" && p.categorieId === id),
          recettes.autres.parCategorie.find((c) => c.categorieId === id)?.montantFcfa ?? 0,
          { categorieId: id },
        ),
      )
      .filter((l) => l.prevuFcfa !== 0 || l.realiseFcfa !== 0),
  ];
  const totalPrevuFcfa = prevu(() => true);
  return {
    lignes,
    tropPercuFcfa: recettes.inscriptions.tropPercuFcfa,
    totalPrevuFcfa,
    totalRealiseFcfa: recettes.totalFcfa,
    tauxRealisation: taux(recettes.totalFcfa, totalPrevuFcfa),
  };
}

/** Compte rendu COMPLET, détail du sponsoring compris : à passer par `masquerDetail`. */
export function composerCompteRendu(donnees: Donnees, jusquAu?: string): CompteRendu {
  const { encaissements: liste, surAnnules, apportsEnNature } = encaissements(donnees, jusquAu);
  const depenses = etatDepenses(donnees, jusquAu);
  const recettes = recettesRealisees(donnees, liste);
  const realiseFcfa = recettes.totalFcfa - depenses.total.payeFcfa;
  return {
    jusquAu: jusquAu ?? null,
    recettes,
    prevuRealise: prevuRealise(donnees, recettes),
    horsTresorerie: {
      apportsEnNature: {
        totalFcfa: somme(apportsEnNature, (a) => a.montantFcfa),
        parEntreprise: apportsEnNature,
      },
      encaisseSurAnnules: {
        ...surAnnules,
        totalFcfa: surAnnules.inscriptionsFcfa + surAnnules.cotisationsFcfa,
      },
    },
    depenses: {
      total: depenses.total,
      commissions: depenses.commissions.filter((c) => c.lignes.length > 0),
    },
    payeesPuisAnnulees: {
      totalFcfa: somme(depenses.aSuivre, (d) => d.resteARembourserFcfa),
      depenses: depenses.aSuivre,
    },
    resultat: {
      realiseFcfa,
      apresEngagementsFcfa: realiseFcfa - depenses.total.resteAPayerFcfa,
    },
  };
}

/** Retire toute clé qui porte un nom d'entreprise, sauf pour un compte habilité. */
export function masquerDetail(compteRendu: CompteRendu, voirDetail: boolean): CompteRendu {
  if (voirDetail) return compteRendu;
  const { recettes, horsTresorerie } = compteRendu;
  return {
    ...compteRendu,
    recettes: { ...recettes, sponsoring: { totalFcfa: recettes.sponsoring.totalFcfa } },
    horsTresorerie: {
      ...horsTresorerie,
      apportsEnNature: { totalFcfa: horsTresorerie.apportsEnNature.totalFcfa },
    },
  };
}
