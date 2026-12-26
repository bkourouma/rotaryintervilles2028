// Schémas des actions sur les commentaires. Module pur, importable côté formulaire.
import { z } from "zod";

import { erreurDeType, identifiantSchema, identifiantsSchema, texte } from "./commun";

export const LONGUEUR_MAX_COMMENTAIRE = 2000;
export const MAX_MENTIONS = 20;

const texteCommentaireSchema = texte(1, LONGUEUR_MAX_COMMENTAIRE);

export const ajoutCommentaireSchema = z.object(
  {
    activiteId: identifiantSchema,
    texte: texteCommentaireSchema,
    /** Identifiants des comptes mentionnés, fournis par le formulaire. */
    mentionIds: identifiantsSchema(MAX_MENTIONS),
  },
  { error: erreurDeType() },
);
export type AjoutCommentaire = z.output<typeof ajoutCommentaireSchema>;

/** `mentionIds` absent : mentions inchangées ; présent : il les remplace. */
export const modificationCommentaireSchema = z.object(
  {
    id: identifiantSchema,
    texte: texteCommentaireSchema,
    mentionIds: identifiantsSchema(MAX_MENTIONS).unwrap().optional(),
  },
  { error: erreurDeType() },
);
export type ModificationCommentaire = z.output<typeof modificationCommentaireSchema>;

export const commentaireIdSchema = identifiantSchema;
export const activiteIdSchema = identifiantSchema;
