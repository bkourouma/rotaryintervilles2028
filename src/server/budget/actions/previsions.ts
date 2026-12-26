"use server";

import { ecritureBudget, avecProfilBudget, type Resultat } from "../action";
import * as previsions from "../previsions";
import {
  creationPrevisionSchema,
  importPrevisionsSchema,
  modificationPrevisionSchema,
  previsionIdSchema,
} from "../validation";

export async function listerPrevisions(): Promise<
  Resultat<{
    previsions: previsions.VuePrevision[];
    totalFcfa: number;
    droits: { gerer: boolean };
  }>
> {
  return avecProfilBudget(previsions.lister);
}

export async function creerPrevision(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(creationPrevisionSchema, entree, (donnees, profil) =>
    previsions.creer(profil, donnees),
  );
}

export async function modifierPrevision(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(modificationPrevisionSchema, entree, (donnees, profil) =>
    previsions.modifier(profil, donnees),
  );
}

export async function supprimerPrevision(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(previsionIdSchema, entree, ({ previsionId }, profil) =>
    previsions.supprimer(profil, previsionId),
  );
}

/** En cas d'erreurs (clés `ligne.<n>` ou `contenu`), aucune prévision n'est créée. */
export async function importerPrevisions(
  entree: unknown,
): Promise<Resultat<previsions.BilanImportPrevisions>> {
  const resultat = await ecritureBudget(importPrevisionsSchema, entree, ({ contenu }, profil) =>
    previsions.importer(profil, contenu),
  );
  if (!resultat.ok) return resultat;
  return "erreurs" in resultat
    ? { ok: false, erreurs: resultat.erreurs }
    : { ok: true, ...resultat.bilan };
}
