// Schémas des notifications. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  caseACocherSchema,
  erreurDeType,
  identifiantSchema,
  paginationSchema,
} from "./commun";

export const listeNotificationsSchema = paginationSchema.extend({
  nonLuesSeulement: caseACocherSchema,
});

export const identifiantNotificationSchema = identifiantSchema;

export const sansEntreeSchema = z.object({}, { error: erreurDeType() });

export const preferencesNotificationsSchema = z.object(
  {
    // Pas de valeur par défaut : une entrée vide ne doit pas couper les e-mails.
    rappelsCourriel: z.boolean({ error: erreurDeType("Indiquez oui ou non.") }),
  },
  { error: erreurDeType() },
);
