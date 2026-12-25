// Schémas des dossiers. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  erreurDeType,
  facultatif,
  identifiantSchema,
} from "@/server/projet/validation/commun";

import { espaceSchema, nomDossierSchema } from "./commun";

export const dossierIdSchema = identifiantSchema;

export const creationDossierSchema = z.object(
  {
    nom: nomDossierSchema,
    espace: espaceSchema,
    /** Absent : à la racine de l'espace. */
    parentId: facultatif(identifiantSchema),
  },
  { error: erreurDeType() },
);

export const renommageDossierSchema = z.object(
  { id: identifiantSchema, nom: nomDossierSchema },
  { error: erreurDeType() },
);

export const deplacementDossierSchema = z.object(
  { id: identifiantSchema, espace: espaceSchema, parentId: facultatif(identifiantSchema) },
  { error: erreurDeType() },
);
