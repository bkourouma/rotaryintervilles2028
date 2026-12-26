// Schémas du journal des échanges et des relances. Module pur, importable côté formulaire.
import { z } from "zod";

import { aujourdhui } from "@/server/projet/dates";
import {
  choix,
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  paginationSchema,
  prioriteSchema,
  texte,
  texteLongSchema,
  titreSchema,
} from "@/server/projet/validation/commun";

import { TYPES_ECHANGE } from "../constantes";

export const ECHANGE_FUTUR =
  "La date d’un échange ne peut pas être dans le futur\u00A0: utilisez la date de relance.";

const dateEchangeSchema = dateSchema.refine((jour) => jour <= aujourdhui(), {
  error: ECHANGE_FUTUR,
});
const prochaineActionSchema = texte(1, 500);

export const ajoutEchangeSchema = z.object(
  {
    entrepriseId: identifiantSchema,
    date: dateEchangeSchema,
    type: choix(TYPES_ECHANGE),
    resume: texteLongSchema,
    prochaineAction: facultatif(prochaineActionSchema),
    relanceLe: facultatif(dateSchema),
  },
  { error: erreurDeType() },
);

/** Un champ absent reste inchangé ; vide ou `null` efface l'action ou la relance. */
export const modificationEchangeSchema = z.object(
  {
    id: identifiantSchema,
    date: dateEchangeSchema.optional(),
    type: choix(TYPES_ECHANGE).optional(),
    resume: texteLongSchema.optional(),
    prochaineAction: effacable(prochaineActionSchema),
    relanceLe: effacable(dateSchema),
  },
  { error: erreurDeType() },
);

export const echangeIdSchema = identifiantSchema;

export const listeEchangesSchema = z.object(
  { entrepriseId: identifiantSchema, ...paginationSchema.shape },
  { error: erreurDeType() },
);

/**
 * Activité créée à partir d'un échange. Le titre et la description sont lus par la
 * commission Sponsoring & partenariats : rien n'y est repris de l'entreprise.
 */
export const activiteEchangeSchema = z.object(
  {
    echangeId: identifiantSchema,
    titre: titreSchema,
    description: facultatif(texteLongSchema),
    responsableId: facultatif(identifiantSchema),
    priorite: facultatif(prioriteSchema),
    echeance: facultatif(dateSchema),
  },
  { error: erreurDeType() },
);
