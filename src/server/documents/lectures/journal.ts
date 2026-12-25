// Historique d'un document, et journal général (documents purgés compris).
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import { LIBELLES_EVENEMENT_DOCUMENT, type EvenementDocument } from "../constantes";
import {
  CHAMPS_DROITS_DOCUMENT,
  peutVoirDocument,
  peutVoirJournalDocument,
  peutVoirJournalGeneral,
} from "../droits";
import { MESSAGES_DOCUMENT } from "../services/commun";
import { CHAMPS_PERSONNE, type Personne } from "./vues";

export interface EntreeJournalDocument {
  id: string;
  documentId: string;
  /** Titre au moment de l'événement. */
  titre: string;
  evenement: EvenementDocument;
  libelle: string;
  details: string | null;
  acteur: Personne;
  le: Date;
}

async function lireJournal(
  where: { documentId?: string },
  { page, parPage }: { page: number; parPage: number },
): Promise<Page<EntreeJournalDocument>> {
  const [lignes, total] = await db.$transaction([
    db.journalDocument.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...decalage({ page, parPage }),
      include: { acteur: { select: CHAMPS_PERSONNE } },
    }),
    db.journalDocument.count({ where }),
  ]);
  return paginer(
    lignes.map(({ id, documentId, titre, evenement, details, acteur, createdAt }) => ({
      id,
      documentId,
      titre,
      evenement,
      libelle: LIBELLES_EVENEMENT_DOCUMENT[evenement],
      details,
      acteur,
      le: createdAt,
    })),
    total,
    { page, parPage },
  );
}

export async function journalDocument(
  { documentId, ...pagination }: { documentId: string; page: number; parPage: number },
  profil: Profil,
): Promise<Page<EntreeJournalDocument>> {
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: CHAMPS_DROITS_DOCUMENT,
  });
  // Document purgé : seul le titulaire du journal général en lit encore l'historique.
  if (!peutVoirJournalGeneral(profil)) {
    const connu =
      document &&
      (peutVoirDocument(profil, document) || peutVoirJournalDocument(profil, document));
    if (!connu) {
      throw new ErreurMetier(MESSAGES_DOCUMENT.INTROUVABLE);
    }
    exiger(peutVoirJournalDocument(profil, document));
  }
  return lireJournal({ documentId }, pagination);
}

export async function journalGeneralDocuments(
  pagination: { page: number; parPage: number },
  profil: Profil,
): Promise<Page<EntreeJournalDocument>> {
  exiger(peutVoirJournalGeneral(profil));
  return lireJournal({}, pagination);
}
