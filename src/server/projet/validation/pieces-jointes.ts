// Schémas des pièces jointes. Module pur, importable côté formulaire.
import { z } from "zod";

import { erreurDeType, identifiantSchema } from "./commun";

export const UN_SEUL_PARENT =
  "Indiquez une activité, un compte rendu ou une dépense, et un seul des trois.";

/**
 * `{ activiteId }`, `{ compteRenduId }` ou `{ depenseId }` : exactement un. Sortie
 * `{ type, id }`. Ce sont aussi les paramètres d'URL de la route d'envoi.
 */
export const parentPieceSchema = z
  .strictObject(
    {
      activiteId: identifiantSchema.optional(),
      compteRenduId: identifiantSchema.optional(),
      depenseId: identifiantSchema.optional(),
    },
    { error: erreurDeType(UN_SEUL_PARENT) },
  )
  .refine((parent) => Object.values(parent).filter(Boolean).length === 1, {
    error: UN_SEUL_PARENT,
  })
  .transform(({ activiteId, compteRenduId, depenseId }) => {
    if (activiteId) return { type: "activite" as const, id: activiteId };
    if (compteRenduId) return { type: "compteRendu" as const, id: compteRenduId };
    return { type: "depense" as const, id: depenseId as string };
  });
export type ParentPiece = z.output<typeof parentPieceSchema>;

export const pieceJointeIdSchema = identifiantSchema;
