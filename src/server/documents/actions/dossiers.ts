"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`.
import { ecritureProjet, type Resultat } from "@/server/projet/action";

import * as dossiers from "../services/dossiers";
import * as schemas from "../validation/dossiers";

export async function creerDossier(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.creationDossierSchema, entree, dossiers.creerDossier);
}

export async function renommerDossier(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.renommageDossierSchema, entree, dossiers.renommerDossier);
}

export async function deplacerDossier(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.deplacementDossierSchema, entree, dossiers.deplacerDossier);
}

export async function supprimerDossier(dossierId: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.dossierIdSchema,
    dossierId,
    dossiers.supprimerDossier,
    "dossierId",
  );
}
