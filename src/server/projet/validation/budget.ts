// Schémas du suivi budgétaire. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  caseACocherSchema,
  commissionSchema,
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  montantFcfaSchema,
  montantPrevuFcfaSchema,
  paginationSchema,
  statutDepenseSchema,
  texte,
  titreSchema,
} from "./commun";

/** Une action serveur de Next est limitée à 1 Mo : marge pour l'UTF-8 et l'enveloppe. */
export const LONGUEUR_MAX_IMPORT = 200_000;
export const MAX_LIGNES_IMPORT = 1000;

const beneficiaireSchema = texte(1, 150);

export const creationLigneBudgetSchema = z.object(
  {
    commission: commissionSchema,
    libelle: titreSchema,
    montantPrevuFcfa: montantPrevuFcfaSchema,
  },
  { error: erreurDeType() },
);

/** La commission d'une ligne ne change pas : ses dépenses changeraient de commission. */
export const modificationLigneBudgetSchema = z.object(
  {
    ligneId: identifiantSchema,
    libelle: titreSchema.optional(),
    montantPrevuFcfa: montantPrevuFcfaSchema.optional(),
  },
  { error: erreurDeType() },
);

export const saisieDepenseSchema = z.object(
  {
    ligneId: identifiantSchema,
    libelle: titreSchema,
    montantFcfa: montantFcfaSchema,
    date: dateSchema,
    beneficiaire: facultatif(beneficiaireSchema),
  },
  { error: erreurDeType() },
);

export const modificationDepenseSchema = z.object(
  {
    depenseId: identifiantSchema,
    ligneId: identifiantSchema.optional(),
    libelle: titreSchema.optional(),
    montantFcfa: montantFcfaSchema.optional(),
    date: dateSchema.optional(),
    /** Absent : inchangé ; vide ou `null` : effacé. */
    beneficiaire: effacable(beneficiaireSchema),
  },
  { error: erreurDeType() },
);

export const annulationDepenseSchema = z.object(
  { depenseId: identifiantSchema, motif: texte(3, 500) },
  { error: erreurDeType() },
);

/** Le champ est obligatoire ; vide ou `null` efface le seuil. */
export const seuilApprobationSchema = z.object(
  {
    seuilFcfa: z.preprocess(
      (valeur) => (typeof valeur === "string" && valeur.trim() === "" ? null : valeur),
      montantPrevuFcfaSchema.nullable(),
    ),
  },
  { error: erreurDeType() },
);

export const filtresDepensesSchema = z.object(
  {
    commission: facultatif(commissionSchema),
    ligneId: facultatif(identifiantSchema),
    statut: facultatif(statutDepenseSchema),
    /** Seulement les dépenses qui attendent leur validation. */
    enAttente: caseACocherSchema,
    ...paginationSchema.shape,
  },
  { error: erreurDeType() },
);

export const importBudgetSchema = z.object(
  {
    /** Texte du fichier CSV, lu en UTF-8. */
    contenu: z
      .string({ error: erreurDeType("Choisissez un fichier CSV.") })
      .max(LONGUEUR_MAX_IMPORT, { error: "Le fichier est trop volumineux." })
      .refine((contenu) => contenu.trim() !== "", { error: "Le fichier est vide." }),
  },
  { error: erreurDeType() },
);

export const exportBudgetSchema = z.object(
  { commission: facultatif(commissionSchema) },
  { error: erreurDeType() },
);
