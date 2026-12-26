// Logique d’affichage des recettes et des prévisions. Module pur, testé par
// tests/admin/finances/recettes*.test.ts. Le moteur reste seul juge ; aucun montant n’est
// additionné ni recalculé ici.
import type { SigneMarque, TonMarque } from "@/components/admin/Statut";
import type { DepenseASuivre } from "@/server/budget/calcul/depenses";
import type { VueRecette } from "@/server/budget/recettes";
import type { Alertes } from "@/server/budget/rapports/lectures";
import type { StatutRecette } from "@/server/budget/validation";
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
} from "@/server/validation/constantes";

export const CHEMIN_BUDGET = "/admin/finances";
export const CHEMIN_RECETTES = "/admin/finances/recettes";
export const CHEMIN_NOUVELLE = `${CHEMIN_RECETTES}/nouvelle`;
export const CHEMIN_PREVISIONS = `${CHEMIN_RECETTES}/previsions`;

export const lienModifier = (id: string) => `${CHEMIN_RECETTES}/${id}/modifier`;

export const LIBELLES_STATUT_RECETTE: Record<StatutRecette, string> = {
  EN_ATTENTE: "À valider",
  VALIDEE: "Validée",
  ANNULEE: "Annulée",
};

export const APPARENCES_RECETTE: Record<
  StatutRecette,
  { ton: TonMarque; signe: SigneMarque }
> = {
  EN_ATTENTE: { ton: "jaune", signe: "horloge" },
  VALIDEE: { ton: "terre", signe: "coche" },
  ANNULEE: { ton: "barre", signe: "barre" },
};

export const libelleTaux = (taux: number | null): string =>
  taux === null ? "Sans prévision" : `${taux}\u00A0%`;

// --- Validation : double regard ---

export interface ControleRecette {
  /** Seule condition pour montrer « Valider ». */
  possible: boolean;
  /** Pourquoi ce compte habilité ne peut pas valider ; `null` s’il le peut. */
  raison: string | null;
}

export const RAISON_DOUBLE_REGARD =
  "Vous avez saisi ou modifié cette recette\u00A0: un autre compte habilité doit la valider.";
export const RAISON_JUSTIFICATIF =
  "Son justificatif est un document que votre compte ne voit pas\u00A0: un autre compte habilité, qui le voit, doit la valider.";

/** `null` : rien à dire (recette close, ou compte qui ne gère pas les recettes). */
export function controleValidation(
  recette: Pick<VueRecette, "statut" | "droits" | "aJustificatif" | "documentId">,
  gere: boolean,
): ControleRecette | null {
  if (recette.statut !== "EN_ATTENTE" || !gere) return null;
  if (!recette.droits.valider) {
    return { possible: false, raison: RAISON_DOUBLE_REGARD };
  }
  if (recette.aJustificatif && recette.documentId === null) {
    return { possible: false, raison: RAISON_JUSTIFICATIF };
  }
  return { possible: true, raison: null };
}

/** Ce que le compte a lu avant de valider : la validation est refusée si cela a changé. */
export function empreinteRecette(r: VueRecette): string {
  return JSON.stringify([
    r.categorieId,
    r.libelle,
    r.montantFcfa,
    r.date,
    r.aJustificatif,
    r.documentId,
    r.depenseRemboursee?.id ?? null,
  ]);
}

// --- Saisie ---

interface Option {
  valeur: string;
  libelle: string;
}

/** Catégories en service, plus celle de la recette si elle a été désactivée depuis. */
export function optionsCategories(
  categories: readonly { id: string; libelle: string; active: boolean }[],
  actuelle?: string,
): Option[] {
  return categories
    .filter((c) => c.active || c.id === actuelle)
    .map((c) => ({
      valeur: c.id,
      libelle: c.active ? c.libelle : `${c.libelle} (désactivée)`,
    }));
}

export function optionsDocuments(
  documents: readonly { id: string; titre: string }[],
  actuel: string | null = null,
): Option[] {
  const options = documents.map((d) => ({ valeur: d.id, libelle: d.titre }));
  if (actuel && !documents.some((d) => d.id === actuel)) {
    options.unshift({ valeur: actuel, libelle: "Justificatif actuel" });
  }
  return options;
}

/** Dépenses payées puis annulées, plus celle déjà liée à la recette. */
export function optionsRemboursement(
  depenses: readonly Pick<DepenseASuivre, "depenseId" | "libelle" | "commissionNom">[],
  actuelle: { id: string; libelle: string } | null = null,
): Option[] {
  const options = depenses.map((d) => ({
    valeur: d.depenseId,
    libelle: `${d.libelle} (${d.commissionNom})`,
  }));
  if (actuelle && !depenses.some((d) => d.depenseId === actuelle.id)) {
    options.push({ valeur: actuelle.id, libelle: actuelle.libelle });
  }
  return options;
}

/** Saisie préremplie depuis l’alerte d’une dépense à rembourser. */
export function propositionRemboursement(
  depense: Pick<DepenseASuivre, "depenseId" | "libelle" | "resteARembourserFcfa">,
) {
  return {
    libelle: `Remboursement\u00A0: ${depense.libelle}`.slice(0, 150).trim(),
    montantFcfa: String(depense.resteARembourserFcfa),
    depenseRembourseeId: depense.depenseId,
  };
}

// --- Prévisions ---

/** Un seul choix « recette prévue » : il porte le type et sa cible, sans JavaScript. */
export function optionsCibles(
  categories: readonly { id: string; libelle: string; active: boolean }[],
): Option[] {
  return [
    ...CODES_FORMULE.map((formule) => ({
      valeur: `INSCRIPTION:${formule}`,
      libelle: `Inscriptions\u00A0: ${LIBELLES_CODE_FORMULE[formule]}`,
    })),
    { valeur: "COTISATION_CLUB", libelle: "Cotisations des clubs" },
    { valeur: "SPONSORING", libelle: "Sponsoring" },
    ...categories
      .filter((c) => c.active)
      .map((c) => ({
        valeur: `AUTRE:${c.id}`,
        libelle: `Autres recettes\u00A0: ${c.libelle}`,
      })),
  ];
}

export function lireCible(valeur: string): {
  type: string;
  formule?: string;
  categorieId?: string;
} {
  const [type = "", cible] = valeur.split(":");
  if (type === "INSCRIPTION") return { type, formule: cible };
  if (type === "AUTRE") return { type, categorieId: cible };
  return { type };
}

// --- Alertes ---

export function aDesAlertes(a: Alertes): boolean {
  return (
    a.lignesDepassees.length > 0 ||
    a.depensesEnAttente.nombre > 0 ||
    a.recettesEnAttente.nombre > 0 ||
    a.versementsSponsorsEnAttente.nombre > 0 ||
    a.payeesPuisAnnulees.depenses.length > 0
  );
}
