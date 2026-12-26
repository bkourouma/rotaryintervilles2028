/**
 * Socle des tests du module du budget. À importer EN PREMIER. Il réexporte tout
 * `../sponsors/helpers` (comptes, session, documents, dépenses, sponsors) : un test
 * n'importe que ce fichier.
 *
 *   import { recetteManuelle, seConnecter, tresorier, viderBudget } from "./helpers";
 *
 *   vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
 *   vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
 *
 *   beforeEach(viderBudget);
 *
 * Les fabriques écrivent en base sans passer par les services ni les droits.
 */
import "../sponsors/helpers";

import { createHash } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { cleCategorieRecette } from "@/server/budget/constantes";

export * from "../sponsors/helpers";
/** Les deux modules partagent leur bloc de tables : un seul vidage. */
export { viderSponsors as viderBudget } from "../sponsors/helpers";

const base = async () => (await import("@/server/db")).db;

let numero = 0;

/** Catégorie active de plus. Celles de la migration existent déjà : don, subvention… */
export async function categorieRecette(
  surcharges: Partial<Prisma.CategorieRecetteUncheckedCreateInput> = {},
) {
  numero += 1;
  const { libelle = `Catégorie fictive ${numero}` } = surcharges;
  return (await base()).categorieRecette.create({
    data: { libelle, cle: cleCategorieRecette(libelle), ...surcharges },
  });
}

/** Don de 100 FCFA, non validé. */
export async function recetteManuelle(
  surcharges: Partial<Prisma.RecetteManuelleUncheckedCreateInput> & { saisieParId: string },
) {
  return (await base()).recetteManuelle.create({
    data: {
      categorieId: "don",
      libelle: "Recette fictive",
      montantFcfa: 100,
      date: "2027-04-10",
      ...surcharges,
    },
  });
}

/** Recette validée, donc comptée dans les recettes réalisées. */
export function recetteValidee(
  surcharges: Parameters<typeof recetteManuelle>[0] & { valideeParId: string },
) {
  return recetteManuelle({ valideeLe: new Date(), ...surcharges });
}

/** Ligne de type SPONSORING par défaut. `cle` est unique, sans suivre la règle du service. */
export async function previsionRecette(
  surcharges: Partial<Prisma.PrevisionRecetteUncheckedCreateInput> = {},
) {
  numero += 1;
  return (await base()).previsionRecette.create({
    data: {
      type: "SPONSORING",
      libelle: `Prévision fictive ${numero}`,
      cle: `prevision-fictive-${numero}`,
      montantPrevuFcfa: 1000,
      ...surcharges,
    },
  });
}

export async function exerciceBudget(
  surcharges: Partial<Prisma.ExerciceBudgetUncheckedCreateInput> & { modifieParId: string },
) {
  return (await base()).exerciceBudget.create({
    data: { dateDebut: "2027-01-01", dateFin: "2028-06-30", ...surcharges },
  });
}

/** `empreinte` suit `contenu`, vide par défaut (« {} »). */
export async function arreteComptes(
  surcharges: Partial<Prisma.ArreteComptesUncheckedCreateInput> & { creeParId: string },
) {
  const { contenu = "{}" } = surcharges;
  return (await base()).arreteComptes.create({
    data: {
      date: "2027-06-30",
      contenu,
      empreinte: createHash("sha256").update(contenu).digest("hex"),
      ...surcharges,
    },
  });
}
