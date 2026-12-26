"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import type { Page } from "@/server/admin/pagination";
import { ecritureProjet, lectureProjet, type Resultat } from "@/server/projet/action";
import { paginationSchema } from "@/server/projet/validation/commun";

import * as desabonnement from "../desabonnement";
import {
  desabonnementContactSchema,
  retablissementContactSchema,
} from "../validation/desinscriptions";

export async function listerDesinscriptions(
  entree: unknown = {},
): Promise<Resultat<Page<desabonnement.Desinscription>>> {
  return lectureProjet(paginationSchema, entree, desabonnement.listerDesinscriptions);
}

export async function desabonnerContact(entree: unknown): Promise<Resultat> {
  return ecritureProjet(desabonnementContactSchema, entree, desabonnement.desabonnerContact);
}

export async function retablirContact(entree: unknown): Promise<Resultat> {
  return ecritureProjet(retablissementContactSchema, entree, desabonnement.retablirContact);
}
