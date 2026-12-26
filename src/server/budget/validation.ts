// Schémas du module du budget. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  dateSchema,
  effacable,
  erreurDeType,
  facultatif,
  identifiantSchema,
  moisSchema,
  montantFcfaSchema,
  montantPrevuFcfaSchema,
  paginationSchema,
  texte,
  titreSchema,
} from "@/server/projet/validation/commun";
import { IDS_COMMISSION } from "@/server/projet/referentiel";
import { choix } from "@/server/validation/commun";
import { CODES_FORMULE } from "@/server/validation/constantes";

import { empreinteSchema } from "@/server/sponsors/empreinte";

import { TYPES_RECETTE_PREVUE } from "./constantes";

export { identifiantSchema };

/** Une action serveur de Next est limitée à 1 Mo : marge pour l'UTF-8 et l'enveloppe. */
export const LONGUEUR_MAX_IMPORT_PREVISIONS = 200_000;
export const MAX_LIGNES_IMPORT_PREVISIONS = 1000;
/** Étendue maximale d'une trésorerie, en mois. */
export const MAX_MOIS_TRESORERIE = 120;

export const STATUTS_RECETTE = ["EN_ATTENTE", "VALIDEE", "ANNULEE"] as const;
export type StatutRecette = (typeof STATUTS_RECETTE)[number];

/** Une entrée absente vaut un objet vide. */
const objetFacultatif = <S extends z.ZodRawShape>(forme: S) =>
  z.preprocess((valeur) => valeur ?? {}, z.object(forme, { error: erreurDeType() }));

// --- Recettes saisies à la main ---

export const saisieRecetteSchema = z.object(
  {
    categorieId: identifiantSchema,
    libelle: titreSchema,
    montantFcfa: montantFcfaSchema,
    date: dateSchema,
    documentId: facultatif(identifiantSchema),
    depenseRembourseeId: facultatif(identifiantSchema),
  },
  { error: erreurDeType() },
);

export const modificationRecetteSchema = z.object(
  {
    recetteId: identifiantSchema,
    categorieId: identifiantSchema.optional(),
    libelle: titreSchema.optional(),
    montantFcfa: montantFcfaSchema.optional(),
    date: dateSchema.optional(),
    /** Absent : inchangé ; vide ou `null` : effacé. */
    documentId: effacable(identifiantSchema),
    depenseRembourseeId: effacable(identifiantSchema),
  },
  { error: erreurDeType() },
);

export const recetteIdSchema = z.object(
  { recetteId: identifiantSchema },
  { error: erreurDeType() },
);

/** `empreinte` : celle de la recette lue à l'écran (`VueRecette.empreinte`). */
export const validationRecetteSchema = z.object(
  { recetteId: identifiantSchema, empreinte: empreinteSchema },
  { error: erreurDeType() },
);

export const annulationRecetteSchema = z.object(
  { recetteId: identifiantSchema, motif: texte(3, 500) },
  { error: erreurDeType() },
);

export const filtresRecettesSchema = objetFacultatif({
  categorieId: facultatif(identifiantSchema),
  statut: facultatif(choix(STATUTS_RECETTE)),
  ...paginationSchema.shape,
});

// --- Prévisions ---

export const creationPrevisionSchema = z
  .object(
    {
      type: choix(TYPES_RECETTE_PREVUE),
      /** INSCRIPTION seulement. */
      formule: facultatif(choix(CODES_FORMULE)),
      /** AUTRE seulement. */
      categorieId: facultatif(identifiantSchema),
      /** Absent : le nom de la cible. Ignoré pour le sponsoring, toujours anonyme. */
      libelle: facultatif(titreSchema),
      montantPrevuFcfa: montantPrevuFcfaSchema,
    },
    { error: erreurDeType() },
  )
  .superRefine(({ type, formule, categorieId }, contexte) => {
    const signaler = (path: string, message: string) =>
      contexte.addIssue({ code: "custom", path: [path], message });
    if (type === "INSCRIPTION" && !formule) signaler("formule", "Choisissez la formule.");
    if (type !== "INSCRIPTION" && formule) {
      signaler("formule", "La formule ne concerne que les inscriptions.");
    }
    if (type === "AUTRE" && !categorieId) signaler("categorieId", "Choisissez la catégorie.");
    if (type !== "AUTRE" && categorieId) {
      signaler("categorieId", "La catégorie ne concerne que les autres recettes.");
    }
  });

/** Le type et la cible d'une prévision ne changent pas : supprimez-la et recréez-la. */
export const modificationPrevisionSchema = z.object(
  {
    previsionId: identifiantSchema,
    libelle: titreSchema.optional(),
    montantPrevuFcfa: montantPrevuFcfaSchema.optional(),
  },
  { error: erreurDeType() },
);

export const previsionIdSchema = z.object(
  { previsionId: identifiantSchema },
  { error: erreurDeType() },
);

export const importPrevisionsSchema = z.object(
  {
    /** Texte du fichier CSV, lu en UTF-8. */
    contenu: z
      .string({ error: erreurDeType("Choisissez un fichier CSV.") })
      .max(LONGUEUR_MAX_IMPORT_PREVISIONS, { error: "Le fichier est trop volumineux." })
      .refine((contenu) => contenu.trim() !== "", { error: "Le fichier est vide." }),
  },
  { error: erreurDeType() },
);

// --- Paramètres ---

export const exerciceSchema = z
  .object(
    { dateDebut: facultatif(dateSchema), dateFin: facultatif(dateSchema) },
    { error: erreurDeType() },
  )
  .refine(({ dateDebut, dateFin }) => !dateDebut || !dateFin || dateDebut <= dateFin, {
    error: "La date de fin doit suivre la date de début.",
    path: ["dateFin"],
  });

export const creationCategorieSchema = z.object(
  { libelle: texte(2, 80) },
  { error: erreurDeType() },
);

export const modificationCategorieSchema = z.object(
  {
    categorieId: identifiantSchema,
    libelle: texte(2, 80).optional(),
    active: z.boolean({ error: erreurDeType() }).optional(),
  },
  { error: erreurDeType() },
);

// --- Rapports et arrêtés ---

export const periodeTresorerieSchema = objetFacultatif({
  du: facultatif(moisSchema),
  au: facultatif(moisSchema),
}).refine(({ du, au }) => !du || !au || du <= au, {
  error: "La date de fin doit suivre la date de début.",
  path: ["au"],
});

export const situationSchema = objetFacultatif({
  commission: facultatif(
    z.enum(IDS_COMMISSION, { error: "Choisissez une commission dans la liste." }),
  ),
});

export const arretSchema = z.object(
  { date: dateSchema, note: facultatif(texte(1, 1000)) },
  { error: erreurDeType() },
);

export const arreteIdSchema = z.object({ arreteId: identifiantSchema }, { error: erreurDeType() });
