// Schémas des campagnes. Module pur, importable côté formulaire.
import { z } from "zod";

import { identifiantSchema, paginationSchema } from "@/server/admin/schemas";
import { choix, erreurDeType, facultatif, texte } from "@/server/validation/commun";

import {
  CANAUX_MESSAGE,
  CATEGORIES_MESSAGE,
  MODES_WHATSAPP,
  MOTIFS_ECART,
  STATUTS_CAMPAGNE,
  STATUTS_DESTINATAIRE,
  TYPES_CIBLE,
} from "../constantes";
import { cibleAudienceSchema } from "./audiences";
import { corpsBorne, LONGUEUR_MAX_OBJET } from "./modeles";

const objet = facultatif(
  texte(1, LONGUEUR_MAX_OBJET).regex(/^[^\u0000-\u001f\u007f\u0085\u2028\u2029]*$/, {
    error: "L’objet doit tenir sur une seule ligne.",
  }),
);

const champs = {
  nom: texte(1, 120),
  cible: cibleAudienceSchema,
  objet,
  modeWhatsApp: facultatif(choix(MODES_WHATSAPP)),
  modeleMetaNom: facultatif(texte(1, 512)),
  modeleMetaLangue: facultatif(texte(2, 15)),
};

/**
 * Avec `modeleId`, le contenu du modèle est copié et les champs fournis le remplacent.
 * Sans modèle, `canal`, `categorie` et `corps` sont obligatoires.
 */
export const creationCampagneSchema = z.strictObject(
  {
    ...champs,
    modeleId: facultatif(identifiantSchema),
    canal: facultatif(choix(CANAUX_MESSAGE)),
    categorie: facultatif(choix(CATEGORIES_MESSAGE)),
    corps: facultatif(corpsBorne),
  },
  { error: erreurDeType() },
);

/** Remplace tout le contenu d'un brouillon. */
export const modificationCampagneSchema = z.strictObject(
  {
    campagneId: identifiantSchema,
    ...champs,
    canal: choix(CANAUX_MESSAGE),
    categorie: choix(CATEGORIES_MESSAGE),
    corps: corpsBorne,
  },
  { error: erreurDeType() },
);

/** `planifieeLe` absente : envoi immédiat. */
export const lancementCampagneSchema = z.strictObject(
  {
    campagneId: identifiantSchema,
    planifieeLe: facultatif(z.coerce.date({ error: "La date saisie n’est pas valide." })),
    /** `empreinte` rendue par `apercuAudience` ; absente : aucun contrôle. */
    empreinte: facultatif(texte(1, 128)),
  },
  { error: erreurDeType() },
);

export const annulationCampagneSchema = z.strictObject(
  { campagneId: identifiantSchema, motif: facultatif(texte(1, 300)) },
  { error: erreurDeType() },
);

export const repriseEchecsSchema = z.strictObject(
  {
    campagneId: identifiantSchema,
    /** Reprendre aussi les messages peut-être déjà partis : risque de doublon. */
    inclureIssuesInconnues: z.boolean().default(false),
  },
  { error: erreurDeType() },
);

export const campagneIdSchema = identifiantSchema;
export const destinataireIdSchema = identifiantSchema;

export const listeCampagnesSchema = paginationSchema.extend({
  statut: facultatif(choix(STATUTS_CAMPAGNE)),
  canal: facultatif(choix(CANAUX_MESSAGE)),
  typeCible: facultatif(choix(TYPES_CIBLE)),
});

export const listeDestinatairesSchema = paginationSchema.extend({
  campagneId: identifiantSchema,
  statut: facultatif(choix(STATUTS_DESTINATAIRE)),
  motifEcart: facultatif(choix(MOTIFS_ECART)),
});

export type CreationCampagne = z.output<typeof creationCampagneSchema>;
export type ModificationCampagne = z.output<typeof modificationCampagneSchema>;
export type ListeCampagnes = z.output<typeof listeCampagnesSchema>;
export type ListeDestinataires = z.output<typeof listeDestinatairesSchema>;
