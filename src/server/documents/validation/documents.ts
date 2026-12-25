// Schémas des documents : dépôt, versions, modification, corbeille et liens. Module pur,
// importable côté formulaire.
import { z } from "zod";

import {
  effacable,
  erreurDeType,
  etiquettesSchema,
  facultatif,
  identifiantSchema,
  identifiantsSchema,
  texteLongSchema,
  titreSchema,
} from "@/server/projet/validation/commun";

import {
  espaceSchema,
  noteVersionSchema,
  statutDocumentSchema,
  visibiliteDocumentSchema,
} from "./commun";

export const MAX_COMPTES_NOMMES = 200;

export const documentIdSchema = identifiantSchema;

/** Champs du formulaire de `POST /api/documents`, hors fichier. */
export const depotDocumentSchema = z.object(
  {
    titre: titreSchema,
    description: facultatif(texteLongSchema),
    espace: espaceSchema,
    /** Absent : racine de l'espace. */
    dossierId: facultatif(identifiantSchema),
    /** Absente : celle par défaut de l'espace. */
    visibilite: facultatif(visibiliteDocumentSchema),
    etiquettes: etiquettesSchema,
    /** Comptes nommément autorisés : visibilité RESTREINT seulement. */
    acces: identifiantsSchema(MAX_COMPTES_NOMMES),
    /** Note de la première version. */
    note: facultatif(noteVersionSchema),
  },
  { error: erreurDeType() },
);
export type DepotDocument = z.output<typeof depotDocumentSchema>;

/** Champs du formulaire de `POST /api/documents/[id]/versions`, hors fichier. */
export const nouvelleVersionSchema = z.object(
  { note: facultatif(noteVersionSchema) },
  { error: erreurDeType() },
);

export const restaurationVersionSchema = z.object(
  {
    documentId: identifiantSchema,
    numero: z.coerce
      .number({ error: "Choisissez une version dans la liste." })
      .int({ error: "Choisissez une version dans la liste." })
      .min(1, { error: "Choisissez une version dans la liste." }),
    note: facultatif(noteVersionSchema),
  },
  { error: erreurDeType() },
);

/** Champ absent : inchangé. `description` vide : effacée. `etiquettes` : liste complète. */
export const modificationDocumentSchema = z.object(
  {
    id: identifiantSchema,
    titre: titreSchema.optional(),
    description: effacable(texteLongSchema),
    etiquettes: etiquettesSchema.unwrap().optional(),
  },
  { error: erreurDeType() },
);

export const deplacementDocumentSchema = z.object(
  {
    id: identifiantSchema,
    espace: espaceSchema,
    dossierId: facultatif(identifiantSchema),
    /** Seulement avec un changement d'espace. */
    visibilite: facultatif(visibiliteDocumentSchema),
  },
  { error: erreurDeType() },
);

export const changementStatutSchema = z.object(
  { id: identifiantSchema, statut: statutDocumentSchema },
  { error: erreurDeType() },
);

/** `acces` : liste complète des comptes nommés ; absente, elle reste en l'état. */
export const changementVisibiliteSchema = z.object(
  {
    id: identifiantSchema,
    visibilite: visibiliteDocumentSchema,
    acces: identifiantsSchema(MAX_COMPTES_NOMMES).unwrap().optional(),
  },
  { error: erreurDeType() },
);

export const TYPES_CIBLE = ["activite", "compteRendu", "depense"] as const;
export type TypeCible = (typeof TYPES_CIBLE)[number];

const typeCibleSchema = z.enum(TYPES_CIBLE, {
  error: erreurDeType("Choisissez une activité, un compte rendu ou une dépense."),
});

export const cibleSchema = z.object(
  { type: typeCibleSchema, cibleId: identifiantSchema },
  { error: erreurDeType() },
);

export const lienSchema = z.object(
  { documentId: identifiantSchema, type: typeCibleSchema, cibleId: identifiantSchema },
  { error: erreurDeType() },
);
