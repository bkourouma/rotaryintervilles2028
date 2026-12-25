"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`. Le dépôt et les nouvelles versions passent par les routes
// `/api/documents` (les actions serveur sont limitées à 1 Mo).
import { ecritureProjet, type Resultat } from "@/server/projet/action";

import * as corbeille from "../services/corbeille";
import * as modification from "../services/modification";
import * as schemas from "../validation/documents";

export async function modifierDocument(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.modificationDocumentSchema,
    entree,
    modification.modifierDocument,
  );
}

export async function deplacerDocument(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.deplacementDocumentSchema,
    entree,
    modification.deplacerDocument,
  );
}

export async function changerStatutDocument(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.changementStatutSchema,
    entree,
    modification.changerStatutDocument,
  );
}

export async function changerVisibiliteDocument(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.changementVisibiliteSchema,
    entree,
    modification.changerVisibiliteDocument,
  );
}

export async function restaurerVersion(
  entree: unknown,
): Promise<Resultat<{ id: string; numero: number }>> {
  return ecritureProjet(
    schemas.restaurationVersionSchema,
    entree,
    modification.restaurerVersion,
  );
}

export async function supprimerDocument(
  documentId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.documentIdSchema,
    documentId,
    corbeille.supprimerDocument,
    "documentId",
  );
}

export async function restaurerDocument(
  documentId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.documentIdSchema,
    documentId,
    corbeille.restaurerDocument,
    "documentId",
  );
}

export async function purgerDocument(
  documentId: unknown,
): Promise<Resultat<{ id: string; fichiersEffaces: number; fichiersNonEffaces: number }>> {
  return ecritureProjet(
    schemas.documentIdSchema,
    documentId,
    corbeille.purgerDocument,
    "documentId",
  );
}
