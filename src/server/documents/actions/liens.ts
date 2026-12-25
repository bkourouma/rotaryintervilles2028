"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`.
import { ecritureProjet, type Resultat } from "@/server/projet/action";

import * as liens from "../services/liens";
import { lienSchema } from "../validation/documents";

export async function lierDocument(entree: unknown): Promise<Resultat<{ id: string; libelle: string }>> {
  return ecritureProjet(lienSchema, entree, liens.lierDocument);
}

export async function delierDocument(
  entree: unknown,
): Promise<Resultat<{ documentId: string; libelle: string }>> {
  return ecritureProjet(lienSchema, entree, liens.delierDocument);
}
