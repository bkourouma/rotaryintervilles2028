// Paramètres du budget : devise (fixe), exercice et catégories de recettes saisies.
import type { z } from "zod";

import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";

import { cleCategorieRecette, ID_EXERCICE_BUDGET } from "./constantes";
import { peutReglerBudget, peutVoirRapports, type ProfilSponsoring } from "./droits";
import { relireProfil } from "./recettes";
import type {
  creationCategorieSchema,
  exerciceSchema,
  modificationCategorieSchema,
} from "./validation";

export const CATEGORIE_INTROUVABLE = "Catégorie introuvable.";
export const CATEGORIE_EN_DOUBLE = "Une catégorie porte déjà ce nom.";

export interface ParametresBudget {
  devise: "FCFA";
  exercice: { dateDebut: string | null; dateFin: string | null };
  categories: { id: string; libelle: string; active: boolean }[];
  droits: { regler: boolean };
}

export async function lire(profil: ProfilSponsoring): Promise<ParametresBudget> {
  exiger(peutVoirRapports(profil));
  const [exercice, categories] = await db.$transaction([
    db.exerciceBudget.findUnique({
      where: { id: ID_EXERCICE_BUDGET },
      select: { dateDebut: true, dateFin: true },
    }),
    db.categorieRecette.findMany({ select: { id: true, libelle: true, active: true } }),
  ]);
  categories.sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
  return {
    devise: "FCFA",
    exercice: exercice ?? { dateDebut: null, dateFin: null },
    categories,
    droits: { regler: peutReglerBudget(profil) },
  };
}

export async function definirExercice(
  profil: ProfilSponsoring,
  donnees: z.output<typeof exerciceSchema>,
): Promise<{ dateDebut: string | null; dateFin: string | null }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutReglerBudget(acteur));
    const exercice = {
      dateDebut: donnees.dateDebut ?? null,
      dateFin: donnees.dateFin ?? null,
    };
    await tx.exerciceBudget.upsert({
      where: { id: ID_EXERCICE_BUDGET },
      create: { id: ID_EXERCICE_BUDGET, ...exercice, modifieParId: acteur.id },
      update: { ...exercice, modifieParId: acteur.id },
    });
    await journaliser({ acteur: acteur.id, action: "REGLAGE_EXERCICE", cible: "budget" }, tx);
    return exercice;
  });
}

export async function creerCategorie(
  profil: ProfilSponsoring,
  { libelle }: z.output<typeof creationCategorieSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutReglerBudget(acteur));
    const cle = cleCategorieRecette(libelle);
    if (await tx.categorieRecette.findUnique({ where: { cle } })) {
      throw new ErreurMetier(CATEGORIE_EN_DOUBLE, "libelle");
    }
    const { id } = await tx.categorieRecette.create({
      data: { libelle, cle },
      select: { id: true },
    });
    await journaliser({ acteur: acteur.id, action: "CREATION_CATEGORIE", cible: id }, tx);
    return { id };
  });
}

/** Une catégorie ne se supprime pas : elle se désactive. */
export async function modifierCategorie(
  profil: ProfilSponsoring,
  { categorieId, libelle, active }: z.output<typeof modificationCategorieSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutReglerBudget(acteur));
    if (!(await tx.categorieRecette.findUnique({ where: { id: categorieId } }))) {
      throw new ErreurMetier(CATEGORIE_INTROUVABLE, "categorieId");
    }
    const cle = libelle === undefined ? undefined : cleCategorieRecette(libelle);
    if (cle !== undefined) {
      const homonyme = await tx.categorieRecette.findUnique({ where: { cle } });
      if (homonyme && homonyme.id !== categorieId) {
        throw new ErreurMetier(CATEGORIE_EN_DOUBLE, "libelle");
      }
    }
    await tx.categorieRecette.update({
      where: { id: categorieId },
      data: { libelle, cle, active },
    });
    await journaliser(
      { acteur: acteur.id, action: "MODIFICATION_CATEGORIE", cible: categorieId },
      tx,
    );
    return { id: categorieId };
  });
}
