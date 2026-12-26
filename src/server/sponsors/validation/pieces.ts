// Schémas des justificatifs et des preuves. Module pur, importable côté formulaire. Types
// et taille admis : `ACCEPT_FICHIER` et `TAILLE_MAX_PIECE_JOINTE` de
// `src/server/projet/stockage/types.ts`.
import { z } from "zod";

import { erreurDeType, identifiantSchema } from "@/server/projet/validation/commun";

export const UN_SEUL_PARENT = "Indiquez un versement ou une contrepartie, et un seul des deux.";

/**
 * `{ versementId }` ou `{ contrepartieId }` : exactement un. Sortie `{ type, id }`. Ce sont
 * aussi les paramètres d'URL de la route d'envoi.
 */
export const parentPieceSchema = z
  .strictObject(
    {
      versementId: identifiantSchema.optional(),
      contrepartieId: identifiantSchema.optional(),
    },
    { error: erreurDeType(UN_SEUL_PARENT) },
  )
  .refine(({ versementId, contrepartieId }) => Boolean(versementId) !== Boolean(contrepartieId), {
    error: UN_SEUL_PARENT,
  })
  .transform(({ versementId, contrepartieId }) =>
    versementId
      ? { type: "versement" as const, id: versementId }
      : { type: "contrepartie" as const, id: contrepartieId as string },
  );
export type ParentPieceSponsor = z.output<typeof parentPieceSchema>;

export const pieceIdSchema = identifiantSchema;
