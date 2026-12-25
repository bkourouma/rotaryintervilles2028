// Schémas des actions sur les jalons. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  commissionSchema,
  echeanceJalonSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  statutJalonSchema,
  texteLongSchema,
  titreSchema,
} from "./commun";

/** `calendrier` : `{ precision, echeance }` (JOUR, MOIS) ou `{ precision, periode }`. */
export const creationJalonSchema = z.object(
  {
    titre: titreSchema,
    description: facultatif(texteLongSchema),
    /** Absente : jalon transversal. */
    commission: facultatif(commissionSchema),
    calendrier: echeanceJalonSchema,
  },
  { error: erreurDeType() },
);
export type CreationJalon = z.output<typeof creationJalonSchema>;

/** Un champ absent reste inchangé ; `commission` vide rend le jalon transversal. */
export const modificationJalonSchema = z.object(
  {
    id: identifiantSchema,
    titre: titreSchema.optional(),
    description: effacable(texteLongSchema),
    commission: effacable(commissionSchema),
    calendrier: echeanceJalonSchema.optional(),
  },
  { error: erreurDeType() },
);
export type ModificationJalon = z.output<typeof modificationJalonSchema>;

export const changementStatutJalonSchema = z.object(
  { id: identifiantSchema, statut: statutJalonSchema },
  { error: erreurDeType() },
);

export const jalonIdSchema = identifiantSchema;

/** L'initialisation n'a aucune entrée. */
export const sansEntreeSchema = z.unknown();
