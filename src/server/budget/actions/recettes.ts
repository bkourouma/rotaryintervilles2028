"use server";

import type { Page } from "@/server/admin/pagination";

import { ecritureBudget, lectureBudget, type Resultat } from "../action";
import * as recettes from "../recettes";
import {
  annulationRecetteSchema,
  filtresRecettesSchema,
  modificationRecetteSchema,
  recetteIdSchema,
  saisieRecetteSchema,
  validationRecetteSchema,
} from "../validation";

export async function listerRecettes(
  filtres?: unknown,
): Promise<Resultat<Page<recettes.VueRecette>>> {
  return lectureBudget(filtresRecettesSchema, filtres, (donnees, profil) =>
    recettes.lister(profil, donnees),
  );
}

export async function saisirRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(saisieRecetteSchema, entree, (donnees, profil) =>
    recettes.saisir(profil, donnees),
  );
}

export async function modifierRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(modificationRecetteSchema, entree, (donnees, profil) =>
    recettes.modifier(profil, donnees),
  );
}

export async function supprimerRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(recetteIdSchema, entree, ({ recetteId }, profil) =>
    recettes.supprimer(profil, recetteId),
  );
}

export async function validerRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(validationRecetteSchema, entree, ({ recetteId, empreinte }, profil) =>
    recettes.valider(profil, recetteId, empreinte),
  );
}

export async function annulerRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(annulationRecetteSchema, entree, (donnees, profil) =>
    recettes.annuler(profil, donnees),
  );
}
