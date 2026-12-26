"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureSponsoring` ou `lectureSponsoring`.
import { ecritureSponsoring, lectureSponsoring, type Resultat } from "../action";
import * as echanges from "../echanges";
import * as schemas from "../validation/echanges";

export async function listerEchangesSponsor(entree: unknown) {
  return lectureSponsoring(schemas.listeEchangesSchema, entree, echanges.lister);
}

export async function ajouterEchangeSponsor(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.ajoutEchangeSchema, entree, echanges.ajouter);
}

export async function modifierEchangeSponsor(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.modificationEchangeSchema, entree, echanges.modifier);
}

export async function marquerRelanceFaite(echangeId: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.echangeIdSchema,
    echangeId,
    echanges.marquerRelanceFaite,
    "echangeId",
  );
}

export async function creerActiviteEchange(
  entree: unknown,
): Promise<Resultat<{ id: string; activiteId: string }>> {
  return ecritureSponsoring(schemas.activiteEchangeSchema, entree, echanges.creerActivite);
}
