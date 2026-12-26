// Schémas des contreparties dues aux sponsors. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  choix,
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  texte,
} from "@/server/projet/validation/commun";

import { STATUTS_CONTREPARTIE } from "../constantes";

export const MAX_CONTREPARTIES_TYPES = 20;

const libelleSchema = texte(2, 200);
const statutSchema = choix(STATUTS_CONTREPARTIE);

/**
 * `documentId` : simple référence à la bibliothèque, qui ne vaut pas preuve. Une preuve
 * s'envoie par `POST /api/sponsors/pieces`.
 */
export const ajoutContrepartieSchema = z.object(
  {
    entrepriseId: identifiantSchema,
    libelle: libelleSchema,
    echeance: facultatif(dateSchema),
    responsableId: facultatif(identifiantSchema),
    statut: facultatif(statutSchema),
    documentId: facultatif(identifiantSchema),
  },
  { error: erreurDeType() },
);

/** Un champ absent reste inchangé ; vide ou `null` efface un champ effaçable. */
export const modificationContrepartieSchema = z.object(
  {
    id: identifiantSchema,
    libelle: libelleSchema.optional(),
    echeance: effacable(dateSchema),
    responsableId: effacable(identifiantSchema),
    statut: statutSchema.optional(),
    documentId: effacable(identifiantSchema),
  },
  { error: erreurDeType() },
);

export const contrepartieIdSchema = identifiantSchema;
export const entrepriseIdSchema = identifiantSchema;

/** `libelles` : choisis parmi les contreparties types du format de l'engagement. */
export const ajoutContrepartiesTypesSchema = z.object(
  {
    entrepriseId: identifiantSchema,
    libelles: z
      .array(libelleSchema, { error: erreurDeType() })
      .min(1, { error: "Choisissez au moins une contrepartie." })
      .max(MAX_CONTREPARTIES_TYPES, {
        error: `Choisissez au plus ${MAX_CONTREPARTIES_TYPES} éléments.`,
      }),
  },
  { error: erreurDeType() },
);
