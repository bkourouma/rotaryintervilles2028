"use server";

// Brouillons et lectures des campagnes. Chaque fonction exportée ici est un point d'entrée
// PUBLIC : elle doit passer par `ecritureProjet` ou `lectureProjet`.
import type { Page } from "@/server/admin/pagination";
import { ecritureProjet, lectureProjet, type Resultat } from "@/server/projet/action";

import * as brouillons from "../campagnes/brouillons";
import * as lectures from "../campagnes/lectures";
import {
  campagneIdSchema,
  creationCampagneSchema,
  listeCampagnesSchema,
  listeDestinatairesSchema,
  modificationCampagneSchema,
} from "../validation/campagnes";

export async function creerCampagne(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(creationCampagneSchema, entree, brouillons.creerBrouillon);
}

export async function modifierCampagne(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(modificationCampagneSchema, entree, brouillons.modifierBrouillon);
}

export async function listerCampagnes(
  entree: unknown,
): Promise<Resultat<Page<lectures.ResumeCampagne>>> {
  return lectureProjet(listeCampagnesSchema, entree, lectures.lister);
}

export async function lireCampagne(
  campagneId: unknown,
): Promise<Resultat<{ campagne: lectures.DetailCampagne }>> {
  return lectureProjet(campagneIdSchema, campagneId, lectures.detail, "campagneId");
}

export async function listerDestinatairesCampagne(
  entree: unknown,
): Promise<Resultat<Page<lectures.LigneDestinataire>>> {
  return lectureProjet(listeDestinatairesSchema, entree, lectures.destinataires);
}
