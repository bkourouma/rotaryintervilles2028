"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureSponsoring` ou `lectureSponsoring`.
import { ecritureSponsoring, lectureSponsoring, type Resultat } from "../action";
import * as contreparties from "../contreparties";
import * as schemas from "../validation/contreparties";

export async function listerContreparties(entrepriseId: unknown) {
  return lectureSponsoring(
    schemas.entrepriseIdSchema,
    entrepriseId,
    contreparties.lister,
    "entrepriseId",
  );
}

export async function ajouterContrepartie(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.ajoutContrepartieSchema, entree, contreparties.ajouter);
}

export async function ajouterContrepartiesTypes(
  entree: unknown,
): Promise<Resultat<{ ajoutees: number }>> {
  return ecritureSponsoring(
    schemas.ajoutContrepartiesTypesSchema,
    entree,
    contreparties.ajouterTypes,
  );
}

export async function modifierContrepartie(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.modificationContrepartieSchema,
    entree,
    contreparties.modifier,
  );
}

export async function supprimerContrepartie(
  contrepartieId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.contrepartieIdSchema,
    contrepartieId,
    contreparties.supprimer,
    "contrepartieId",
  );
}
