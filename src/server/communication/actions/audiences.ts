"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import { lectureProjet, type Resultat } from "@/server/projet/action";

import * as apercus from "../audiences/apercus";
import { apercuAudienceSchema, apercuMessageSchema } from "../audiences/schemas";

export async function apercuAudience(
  entree: unknown,
): Promise<Resultat<apercus.ApercuAudience>> {
  return lectureProjet(apercuAudienceSchema, entree, apercus.apercuAudience);
}

export async function apercuMessage(entree: unknown): Promise<Resultat<apercus.ApercuMessage>> {
  return lectureProjet(apercuMessageSchema, entree, apercus.apercuMessage);
}
