// Schémas des actions sur les comptes rendus. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  caseACocherSchema,
  commissionSchema,
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  identifiantsSchema,
  paginationSchema,
  prioriteSchema,
  statutCompteRenduSchema,
  texte,
  texteLongSchema,
  titreSchema,
} from "./commun";

export const MAX_PRESENTS = 200;
export const MAX_DECISIONS = 100;
export const MAX_ACTIONS = 100;

const LISTE_INVALIDE = "La valeur saisie n'est pas valide.";
const LIEN_INVALIDE = "Saisissez un lien complet, commençant par https:// ou http://.";

/** Seuls http et https : le lien sera cliquable à l'écran. */
const lienVisioSchema = z
  .string({ error: erreurDeType(LIEN_INVALIDE) })
  .trim()
  .max(500, { error: "Saisissez au plus 500 caractères." })
  .pipe(z.url({ protocol: /^https?$/, error: LIEN_INVALIDE }));

const lieuSchema = texte(1, 200);

const liste = <T extends z.ZodType>(element: T, maximum: number) =>
  z
    .array(element, { error: LISTE_INVALIDE })
    .max(maximum, { error: `Saisissez au plus ${maximum} éléments.` });

const invitesSchema = liste(texte(2, 120), MAX_PRESENTS).transform((noms) => [...new Set(noms)]);
const decisionsSchema = liste(texte(1, 1000), MAX_DECISIONS);

/** Une action décidée. Son libellé deviendra le titre de l'activité, d'où la même borne. */
const champsAction = {
  libelle: titreSchema,
  commission: facultatif(commissionSchema),
  responsableId: facultatif(identifiantSchema),
  echeance: facultatif(dateSchema),
};

export const creationCompteRenduSchema = z.object(
  {
    titre: titreSchema,
    date: dateSchema,
    /** Absente : réunion plénière. */
    commission: facultatif(commissionSchema),
    lieu: facultatif(lieuSchema),
    lienVisio: facultatif(lienVisioSchema),
    ordreDuJour: facultatif(texteLongSchema),
    presentIds: identifiantsSchema(MAX_PRESENTS),
    invites: invitesSchema.default([]),
    decisions: decisionsSchema.default([]),
    actions: liste(z.object(champsAction, { error: erreurDeType() }), MAX_ACTIONS).default([]),
  },
  { error: erreurDeType() },
);
export type CreationCompteRendu = z.output<typeof creationCompteRenduSchema>;

/**
 * Modification partielle : un champ absent reste inchangé ; vide ou `null` efface
 * (`commission` vide : plénière). Chaque liste fournie remplace la liste entière.
 * Une action existante garde son `id` (et donc son lien vers l'activité) ; sans `id`,
 * elle est créée ; absente de la liste, elle est retirée.
 */
export const modificationCompteRenduSchema = z.object(
  {
    id: identifiantSchema,
    titre: titreSchema.optional(),
    date: dateSchema.optional(),
    commission: effacable(commissionSchema),
    lieu: effacable(lieuSchema),
    lienVisio: effacable(lienVisioSchema),
    ordreDuJour: effacable(texteLongSchema),
    presentIds: identifiantsSchema(MAX_PRESENTS).unwrap().optional(),
    invites: invitesSchema.optional(),
    decisions: decisionsSchema.optional(),
    actions: liste(
      z.object(
        { id: facultatif(identifiantSchema), ...champsAction },
        { error: erreurDeType() },
      ),
      MAX_ACTIONS,
    ).optional(),
  },
  { error: erreurDeType() },
);
export type ModificationCompteRendu = z.output<typeof modificationCompteRenduSchema>;

/**
 * Un champ absent reprend la valeur de l'action décidée ; `responsableId` ou `echeance`
 * vides ou `null` créent l'activité sans.
 */
export const conversionActionSchema = z.object(
  {
    actionId: identifiantSchema,
    titre: facultatif(titreSchema),
    description: facultatif(texteLongSchema),
    commission: facultatif(commissionSchema),
    responsableId: effacable(identifiantSchema),
    echeance: effacable(dateSchema),
    priorite: facultatif(prioriteSchema),
  },
  { error: erreurDeType() },
);
export type ConversionAction = z.output<typeof conversionActionSchema>;

export const filtresComptesRendusSchema = paginationSchema.extend({
  commission: facultatif(commissionSchema),
  /** Réunions plénières seulement. */
  pleniere: caseACocherSchema,
  statut: facultatif(statutCompteRenduSchema),
  du: facultatif(dateSchema),
  au: facultatif(dateSchema),
});
export type FiltresComptesRendus = z.output<typeof filtresComptesRendusSchema>;

export const comptesPresentablesSchema = z.object(
  { commission: facultatif(commissionSchema) },
  { error: erreurDeType() },
);

export const compteRenduIdSchema = identifiantSchema;
