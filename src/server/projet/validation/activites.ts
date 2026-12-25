// Schémas des actions sur les activités. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  commissionSchema,
  dateSchema,
  effacable,
  erreurDeType,
  etiquettesSchema,
  facultatif,
  identifiantSchema,
  identifiantsSchema,
  motifBlocageSchema,
  pourcentageSchema,
  prioriteSchema,
  statutActiviteSchema,
  texte,
  texteLongSchema,
  titreSchema,
} from "./commun";

export const MAX_SOUS_TACHES = 100;
export const MOTIF_BLOCAGE_OBLIGATOIRE = "Indiquez le motif du blocage.";
export const DEBUT_APRES_ECHEANCE = "L'échéance ne peut pas précéder la date de début.";

const libelleSousTacheSchema = texte(1, 200);

export const creationActiviteSchema = z
  .object(
    {
      titre: titreSchema,
      description: facultatif(texteLongSchema),
      commission: commissionSchema,
      responsableId: facultatif(identifiantSchema),
      participantIds: identifiantsSchema(),
      priorite: prioriteSchema.default("NORMALE"),
      dateDebut: facultatif(dateSchema),
      echeance: facultatif(dateSchema),
      jalonId: facultatif(identifiantSchema),
      etiquettes: etiquettesSchema,
    },
    { error: erreurDeType() },
  )
  .refine(({ dateDebut, echeance }) => !dateDebut || !echeance || dateDebut <= echeance, {
    error: DEBUT_APRES_ECHEANCE,
    path: ["echeance"],
  });
export type CreationActivite = z.output<typeof creationActiviteSchema>;

/**
 * Modification partielle : un champ absent reste inchangé ; chaîne vide ou `null` efface
 * un champ effaçable. `participantIds` et `etiquettes` remplacent la liste entière.
 */
export const modificationActiviteSchema = z.object(
  {
    id: identifiantSchema,
    titre: titreSchema.optional(),
    description: effacable(texteLongSchema),
    commission: commissionSchema.optional(),
    responsableId: effacable(identifiantSchema),
    participantIds: identifiantsSchema().unwrap().optional(),
    priorite: prioriteSchema.optional(),
    dateDebut: effacable(dateSchema),
    echeance: effacable(dateSchema),
    jalonId: effacable(identifiantSchema),
    etiquettes: etiquettesSchema.unwrap().optional(),
  },
  { error: erreurDeType() },
);
export type ModificationActivite = z.output<typeof modificationActiviteSchema>;

/** `motifBlocage` est obligatoire pour BLOQUEE et ignoré pour les autres statuts. */
export const changementStatutSchema = z
  .object(
    {
      id: identifiantSchema,
      statut: statutActiviteSchema,
      motifBlocage: facultatif(motifBlocageSchema),
    },
    { error: erreurDeType() },
  )
  .refine(({ statut, motifBlocage }) => statut !== "BLOQUEE" || Boolean(motifBlocage), {
    error: MOTIF_BLOCAGE_OBLIGATOIRE,
    path: ["motifBlocage"],
  });
export type ChangementStatut = z.output<typeof changementStatutSchema>;

export const avancementSchema = z.object(
  { id: identifiantSchema, avancement: pourcentageSchema },
  { error: erreurDeType() },
);

export const ajoutSousTacheSchema = z.object(
  { activiteId: identifiantSchema, libelle: libelleSousTacheSchema },
  { error: erreurDeType() },
);

export const renommageSousTacheSchema = z.object(
  { id: identifiantSchema, libelle: libelleSousTacheSchema },
  { error: erreurDeType() },
);

export const cochageSousTacheSchema = z.object(
  { id: identifiantSchema, faite: z.boolean({ error: erreurDeType() }) },
  { error: erreurDeType() },
);

/** `sousTacheIds` : toutes les sous-tâches de l'activité, dans le nouvel ordre. */
export const ordreSousTachesSchema = z.object(
  { activiteId: identifiantSchema, sousTacheIds: identifiantsSchema(MAX_SOUS_TACHES) },
  { error: erreurDeType() },
);

export const sousTacheIdSchema = identifiantSchema;
