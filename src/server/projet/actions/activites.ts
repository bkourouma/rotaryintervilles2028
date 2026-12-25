"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet` ou `lectureProjet`.
import { ecritureProjet, type Resultat } from "../action";
import { creerActivite as creer } from "../activites/creation";
import * as modification from "../activites/modification";
import * as sousTaches from "../activites/sousTaches";
import * as schemas from "../validation/activites";

export async function creerActivite(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.creationActiviteSchema, entree, creer);
}

export async function modifierActivite(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.modificationActiviteSchema,
    entree,
    modification.modifierActivite,
  );
}

export async function changerStatutActivite(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.changementStatutSchema, entree, modification.changerStatut);
}

export async function modifierAvancementActivite(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.avancementSchema, entree, modification.modifierAvancement);
}

export async function ajouterSousTache(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.ajoutSousTacheSchema, entree, sousTaches.ajouterSousTache);
}

export async function renommerSousTache(entree: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.renommageSousTacheSchema, entree, sousTaches.renommerSousTache);
}

export async function cocherSousTache(entree: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.cochageSousTacheSchema, entree, sousTaches.cocherSousTache);
}

export async function ordonnerSousTaches(entree: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.ordreSousTachesSchema, entree, sousTaches.ordonnerSousTaches);
}

export async function supprimerSousTache(sousTacheId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.sousTacheIdSchema,
    sousTacheId,
    sousTaches.supprimerSousTache,
    "sousTacheId",
  );
}
