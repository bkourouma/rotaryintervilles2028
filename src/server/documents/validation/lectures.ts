// Filtres des listes de documents. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  choix,
  dateSchema,
  erreurDeType,
  facultatif,
  identifiantSchema,
  paginationSchema,
  rechercheTexteSchema,
} from "@/server/projet/validation/commun";
import { TYPES_FICHIER, type ExtensionFichier } from "@/server/projet/stockage/types";

import { espaceSchema, statutDocumentSchema } from "./commun";

/** Valeur de `dossierId` pour les documents rangés hors de tout dossier. */
export const DOSSIER_RACINE = "racine";

export const TRIS_DOCUMENT = ["MODIFICATION", "DEPOT", "ANCIENNETE", "TITRE"] as const;
export type TriDocument = (typeof TRIS_DOCUMENT)[number];
export const LIBELLES_TRI_DOCUMENT: Record<TriDocument, string> = {
  MODIFICATION: "Modifiés récemment",
  DEPOT: "Déposés récemment",
  ANCIENNETE: "Les plus anciens",
  TITRE: "Titre (A à Z)",
};

const extensions = Object.keys(TYPES_FICHIER) as [ExtensionFichier, ...ExtensionFichier[]];

export const rechercheDocumentsSchema = paginationSchema.extend({
  /** Titre, description, étiquettes et nom du fichier courant. */
  texte: rechercheTexteSchema,
  espace: facultatif(espaceSchema),
  /** Identifiant d'un dossier (sans ses sous-dossiers), ou « racine ». */
  dossierId: facultatif(identifiantSchema),
  auteurId: facultatif(identifiantSchema),
  /** Extension du fichier courant. */
  type: facultatif(choix(extensions)),
  statut: facultatif(statutDocumentSchema),
  /** Date de dépôt du document, bornes incluses. */
  du: facultatif(dateSchema),
  au: facultatif(dateSchema),
  tri: facultatif(choix(TRIS_DOCUMENT)),
});
export type RechercheDocuments = z.output<typeof rechercheDocumentsSchema>;

export const pageDocumentsSchema = paginationSchema;

export const documentsRecentsSchema = z.object(
  {
    nombre: z.coerce
      .number({ error: "La valeur saisie n’est pas valide." })
      .int({ error: "La valeur saisie n’est pas valide." })
      .min(1, { error: "La valeur saisie n’est pas valide." })
      .max(50, { error: "Demandez au plus 50 documents." })
      .default(10),
  },
  { error: erreurDeType() },
);

export const arborescenceSchema = z.object({ espace: espaceSchema }, { error: erreurDeType() });

export const journalDocumentSchema = paginationSchema.extend({ documentId: identifiantSchema });
