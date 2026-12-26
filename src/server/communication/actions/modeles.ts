"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import { z } from "zod";

import { avecProfil, ecritureProjet, lectureProjet, type Resultat } from "@/server/projet/action";

import * as service from "../modeles/service";
import {
  creationModeleSchema,
  modeleIdSchema,
  modificationModeleSchema,
} from "../validation/modeles";

export async function listerModeles(): Promise<Resultat<{ modeles: service.Modele[] }>> {
  return avecProfil(service.lister);
}

export async function lireModele(id: unknown): Promise<Resultat<{ modele: service.Modele }>> {
  return lectureProjet(modeleIdSchema, id, service.lire, "id");
}

export async function creerModele(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(creationModeleSchema, entree, service.creer);
}

export async function modifierModele(entree: unknown): Promise<Resultat> {
  return ecritureProjet(modificationModeleSchema, entree, service.modifier);
}

export async function supprimerModele(id: unknown): Promise<Resultat> {
  return ecritureProjet(modeleIdSchema, id, service.supprimer, "id");
}

export async function initialiserModeles(): Promise<Resultat<{ crees: number }>> {
  return ecritureProjet(z.undefined(), undefined, (_, profil) =>
    service.initialiser(profil),
  );
}
