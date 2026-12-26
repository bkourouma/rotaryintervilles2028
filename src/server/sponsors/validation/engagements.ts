// Schémas des engagements et des versements. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  choix,
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  montantFcfaSchema,
  texte,
  texteLongSchema,
} from "@/server/projet/validation/commun";
import { aujourdhui } from "@/server/projet/dates";
import { FORMATS_INTERET } from "@/server/validation/constantes";

import { MOYENS_VERSEMENT, NATURES_ENGAGEMENT } from "../constantes";
import { empreinteSchema } from "../empreinte";

export const LIBELLE_AUTRE_OBLIGATOIRE = "Précisez le format de partenariat.";
export const MONTANT_PROMIS_OBLIGATOIRE = "Indiquez le montant promis.";
export const DESCRIPTION_OBLIGATOIRE = "Décrivez l’apport en nature.";
export const VALEUR_OBLIGATOIRE = "Indiquez la valeur estimée de l’apport.";
export const RECEPTION_FUTURE = "La date de réception ne peut pas être dans le futur.";

/**
 * Engagement d'une entreprise : il est remplacé en entier. Les champs qui ne concernent
 * pas la nature ou le format choisis sont ignorés.
 */
export const engagementSchema = z
  .object(
    {
      entrepriseId: identifiantSchema,
      format: choix(FORMATS_INTERET),
      libelleAutre: facultatif(texte(2, 150)),
      nature: choix(NATURES_ENGAGEMENT),
      montantPromisFcfa: facultatif(montantFcfaSchema),
      description: facultatif(texteLongSchema),
      valeurEstimeeFcfa: facultatif(montantFcfaSchema),
    },
    { error: erreurDeType() },
  )
  .superRefine((e, contexte) => {
    const exiger = (present: unknown, path: string, message: string) => {
      if (present === undefined) contexte.addIssue({ code: "custom", path: [path], message });
    };
    if (e.format === "AUTRE") exiger(e.libelleAutre, "libelleAutre", LIBELLE_AUTRE_OBLIGATOIRE);
    if (e.nature === "NUMERAIRE") {
      exiger(e.montantPromisFcfa, "montantPromisFcfa", MONTANT_PROMIS_OBLIGATOIRE);
    } else {
      exiger(e.description, "description", DESCRIPTION_OBLIGATOIRE);
      exiger(e.valeurEstimeeFcfa, "valeurEstimeeFcfa", VALEUR_OBLIGATOIRE);
    }
  });
export type DonneesEngagement = z.output<typeof engagementSchema>;

export const entrepriseIdSchema = identifiantSchema;
export const versementIdSchema = identifiantSchema;

/** Versement attendu (échéancier), sans réception. */
export const planificationVersementSchema = z.object(
  {
    entrepriseId: identifiantSchema,
    montantAttenduFcfa: montantFcfaSchema,
    datePrevue: dateSchema,
  },
  { error: erreurDeType() },
);

/** Modification de l'échéance : un champ absent reste inchangé. */
export const modificationVersementSchema = z.object(
  {
    id: identifiantSchema,
    montantAttenduFcfa: montantFcfaSchema.optional(),
    datePrevue: dateSchema.optional(),
  },
  { error: erreurDeType() },
);

/**
 * Saisie ou correction d'une réception. `documentId` : simple référence à la bibliothèque,
 * qui ne vaut pas justificatif ; absent = inchangé, vide ou `null` = retirée. Un
 * justificatif s'envoie par `POST /api/sponsors/pieces`.
 */
export const receptionSchema = z.object(
  {
    id: identifiantSchema,
    montantRecuFcfa: montantFcfaSchema,
    dateReception: dateSchema.refine((jour) => jour <= aujourdhui(), { error: RECEPTION_FUTURE }),
    moyen: choix(MOYENS_VERSEMENT),
    documentId: effacable(identifiantSchema),
  },
  { error: erreurDeType() },
);

/** `empreinte` : celle du versement lu à l'écran (`VersementLu.empreinte`). */
export const validationVersementSchema = z.object(
  { versementId: identifiantSchema, empreinte: empreinteSchema },
  { error: erreurDeType() },
);

export const annulationVersementSchema = z.object(
  { id: identifiantSchema, motif: texte(3, 500), empreinte: empreinteSchema },
  { error: erreurDeType() },
);
