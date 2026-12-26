"use server";

// Action PUBLIQUE, sans session : le jeton signé fait foi. À appeler sur un clic (requête
// POST), jamais au simple affichage de la page : les messageries ouvrent les liens d'avance.
import { z } from "zod";

import { executerAction } from "@/server/inscriptions/executer";
import type { Resultat } from "@/server/types";

import { desabonner } from "../desabonnement";

/** Même réponse pour un jeton valide, déjà utilisé, falsifié, inconnu ou mal formé. */
export async function seDesabonner(jeton: unknown): Promise<Resultat<{ message: string }>> {
  return executerAction("seDesabonner", z.unknown(), jeton, desabonner);
}
