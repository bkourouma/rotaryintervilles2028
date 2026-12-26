"use server";

import { avecProfilBudget, ecritureBudget, type Resultat } from "../action";
import * as parametres from "../parametres";
import {
  creationCategorieSchema,
  exerciceSchema,
  modificationCategorieSchema,
} from "../validation";

export async function lireParametresBudget(): Promise<Resultat<parametres.ParametresBudget>> {
  return avecProfilBudget(parametres.lire);
}

export async function definirExercice(
  entree: unknown,
): Promise<Resultat<{ dateDebut: string | null; dateFin: string | null }>> {
  return ecritureBudget(exerciceSchema, entree, (donnees, profil) =>
    parametres.definirExercice(profil, donnees),
  );
}

export async function creerCategorieRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(creationCategorieSchema, entree, (donnees, profil) =>
    parametres.creerCategorie(profil, donnees),
  );
}

export async function modifierCategorieRecette(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(modificationCategorieSchema, entree, (donnees, profil) =>
    parametres.modifierCategorie(profil, donnees),
  );
}
