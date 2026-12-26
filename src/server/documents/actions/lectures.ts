"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `lectureProjet` ou `avecProfil`.
import type { Page } from "@/server/admin/pagination";
import { avecProfil, lectureProjet, type Resultat } from "@/server/projet/action";

import * as documents from "../lectures/documents";
import * as dossiers from "../lectures/dossiers";
import * as journal from "../lectures/journal";
import type { DetailDocument, DocumentEnCorbeille } from "../lectures/documents";
import type { ResumeDossier, ResumeEspace } from "../lectures/dossiers";
import type { EntreeJournalDocument } from "../lectures/journal";
import type { Espace, Personne, ResumeDocument } from "../lectures/vues";
import { cibleSchema, documentIdSchema } from "../validation/documents";
import * as schemas from "../validation/lectures";

export async function rechercherDocuments(
  filtres: unknown,
): Promise<Resultat<Page<ResumeDocument>>> {
  return lectureProjet(
    schemas.rechercheDocumentsSchema,
    filtres,
    documents.rechercherDocuments,
  );
}

export async function documentsRecents(
  entree: unknown = {},
): Promise<Resultat<{ documents: ResumeDocument[] }>> {
  return lectureProjet(schemas.documentsRecentsSchema, entree, documents.documentsRecents);
}

export async function mesDocuments(
  entree: unknown = {},
): Promise<Resultat<Page<ResumeDocument>>> {
  return lectureProjet(schemas.pageDocumentsSchema, entree, documents.mesDocuments);
}

export async function detailDocument(
  documentId: unknown,
): Promise<Resultat<{ document: DetailDocument }>> {
  return lectureProjet(documentIdSchema, documentId, documents.detailDocument, "documentId");
}

export async function corbeilleDocuments(
  entree: unknown = {},
): Promise<Resultat<Page<DocumentEnCorbeille>>> {
  return lectureProjet(schemas.pageDocumentsSchema, entree, documents.corbeilleDocuments);
}

export async function documentsLies(
  entree: unknown,
): Promise<Resultat<{ documents: (ResumeDocument & { droits: { delier: boolean } })[] }>> {
  return lectureProjet(cibleSchema, entree, documents.documentsLies);
}

export async function comptesNommables(
  entree: unknown,
): Promise<Resultat<{ comptes: Personne[] }>> {
  return lectureProjet(schemas.arborescenceSchema, entree, documents.comptesNommables);
}

export async function espacesDocuments(): Promise<Resultat<{ espaces: ResumeEspace[] }>> {
  return avecProfil(dossiers.espacesDocuments);
}

export async function arborescenceDossiers(
  entree: unknown,
): Promise<
  Resultat<{ espace: Espace; documentsRacine: number; dossiers: ResumeDossier[] }>
> {
  return lectureProjet(schemas.arborescenceSchema, entree, dossiers.arborescenceDossiers);
}

export async function journalDocument(
  entree: unknown,
): Promise<Resultat<Page<EntreeJournalDocument>>> {
  return lectureProjet(schemas.journalDocumentSchema, entree, journal.journalDocument);
}

export async function journalGeneralDocuments(
  entree: unknown = {},
): Promise<Resultat<Page<EntreeJournalDocument>>> {
  return lectureProjet(schemas.pageDocumentsSchema, entree, journal.journalGeneralDocuments);
}
