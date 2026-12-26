// Schémas des lectures. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  caseACocherSchema,
  commissionSchema,
  dateSchema,
  erreurDeType,
  facultatif,
  identifiantSchema,
  paginationSchema,
  prioriteSchema,
  rechercheTexteSchema,
  statutActiviteSchema,
  texte,
} from "./commun";

export { intervalleSchema as calendrierSchema } from "./commun";

export const mesActivitesSchema = z.object(
  { inclureCloses: caseACocherSchema },
  { error: erreurDeType() },
);

/** Recherche, filtres et pagination. L'export les reprend et ignore `page` et `parPage`. */
export const filtresActivitesSchema = z
  .object(
    {
      commission: facultatif(commissionSchema),
      responsableId: facultatif(identifiantSchema),
      /** Compte affecté à l'activité : responsable OU participant. */
      participantId: facultatif(identifiantSchema),
      statut: facultatif(statutActiviteSchema),
      priorite: facultatif(prioriteSchema),
      /** Bornes incluses ; une activité sans échéance est alors écartée. */
      echeanceDu: facultatif(dateSchema),
      echeanceAu: facultatif(dateSchema),
      enRetard: caseACocherSchema,
      etiquette: facultatif(texte(1, 40)),
      /** Dans le titre et la description, sans casse ni accents. */
      texte: rechercheTexteSchema,
      ...paginationSchema.shape,
    },
    { error: erreurDeType() },
  )
  .refine(
    ({ echeanceDu, echeanceAu }) => !echeanceDu || !echeanceAu || echeanceDu <= echeanceAu,
    { error: "La date de fin doit suivre la date de début.", path: ["echeanceAu"] },
  );
export type FiltresActivites = z.output<typeof filtresActivitesSchema>;

/** Pour les lectures sans entrée. */
export const sansEntreeSchema = z.unknown();
