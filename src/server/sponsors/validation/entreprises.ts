// Schémas des entreprises, contacts, étapes, conversion, filtres, import et habilitation.
// Module pur, importable côté formulaire.
import { z } from "zod";

import { effacable, identifiantSchema, paginationSchema } from "@/server/projet/validation/commun";
import {
  caseACocherSchema,
  choix,
  emailSchema,
  erreurDeType,
  facultatif,
  telephoneSchema,
  texte,
} from "@/server/validation/commun";
import { FORMATS_INTERET } from "@/server/validation/constantes";

import { ETAPES_SPONSOR, motifObligatoire, ORIGINES_ENTREPRISE } from "../constantes";
import {
  adresseSchema,
  fonctionContactSchema,
  motifEtapeSchema,
  nomContactSchema,
  nomPublicSchema,
  notesSchema,
  prenomsContactSchema,
  raisonSocialeSchema,
  secteurSchema,
  siteWebSchema,
} from "./commun";

const objet = <T extends z.ZodRawShape>(champs: T) =>
  z.object(champs, { error: erreurDeType() });

export const etapeSchema = choix(ETAPES_SPONSOR);
export const origineSchema = choix(ORIGINES_ENTREPRISE);

export const creationEntrepriseSchema = objet({
  raisonSociale: raisonSocialeSchema,
  nomPublic: facultatif(nomPublicSchema),
  secteur: facultatif(secteurSchema),
  siteWeb: facultatif(siteWebSchema),
  adresse: facultatif(adresseSchema),
  notes: facultatif(notesSchema),
  origine: origineSchema.default("DEMARCHAGE"),
  porteurId: facultatif(identifiantSchema),
});
export type CreationEntreprise = z.output<typeof creationEntrepriseSchema>;

export const modificationEntrepriseSchema = objet({
  entrepriseId: identifiantSchema,
  raisonSociale: raisonSocialeSchema.optional(),
  nomPublic: effacable(nomPublicSchema),
  secteur: effacable(secteurSchema),
  siteWeb: effacable(siteWebSchema),
  adresse: effacable(adresseSchema),
  notes: effacable(notesSchema),
  origine: origineSchema.optional(),
  porteurId: effacable(identifiantSchema),
});
export type ModificationEntreprise = z.output<typeof modificationEntrepriseSchema>;

export const changementEtapeSchema = objet({
  entrepriseId: identifiantSchema,
  etape: etapeSchema,
  motif: facultatif(motifEtapeSchema),
}).refine(({ etape, motif }) => !motifObligatoire(etape) || motif !== undefined, {
  error: "Indiquez le motif.",
  path: ["motif"],
});
export type ChangementEtapeSaisi = z.output<typeof changementEtapeSchema>;

export const ajoutContactSchema = objet({
  entrepriseId: identifiantSchema,
  nom: nomContactSchema,
  prenoms: facultatif(prenomsContactSchema),
  fonction: facultatif(fonctionContactSchema),
  email: facultatif(emailSchema),
  telephone: facultatif(telephoneSchema),
  principal: caseACocherSchema,
});
export type AjoutContact = z.output<typeof ajoutContactSchema>;

export const modificationContactSchema = objet({
  contactId: identifiantSchema,
  nom: nomContactSchema.optional(),
  prenoms: effacable(prenomsContactSchema),
  fonction: effacable(fonctionContactSchema),
  email: effacable(emailSchema),
  telephone: effacable(telephoneSchema),
  /** Absent : inchangé. */
  principal: z.boolean({ error: erreurDeType() }).optional(),
});
export type ModificationContact = z.output<typeof modificationContactSchema>;

export const conversionDemandeSchema = objet({
  demandeId: identifiantSchema,
  /** Rattacher à cette entreprise au lieu d'en créer une. */
  entrepriseId: facultatif(identifiantSchema),
  /** Porteur de l'entreprise créée ; ignoré lors d'un rattachement. */
  porteurId: facultatif(identifiantSchema),
});
export type ConversionSaisie = z.output<typeof conversionDemandeSchema>;

const champsFiltres = {
  etape: facultatif(etapeSchema),
  format: facultatif(choix(FORMATS_INTERET)),
  porteurId: facultatif(identifiantSchema),
  secteur: facultatif(secteurSchema),
  /** Seulement les entreprises qui ont une relance due, non faite. */
  relanceDue: caseACocherSchema,
  recherche: facultatif(texte(1, 100)),
};

export const filtresExportSchema = objet(champsFiltres);
export type FiltresExport = z.output<typeof filtresExportSchema>;

export const filtresEntreprisesSchema = objet({ ...champsFiltres, ...paginationSchema.shape });
export type FiltresEntreprises = z.output<typeof filtresEntreprisesSchema>;

export const paginationDemandesSchema = paginationSchema;

/** Une action serveur de Next est limitée à 1 Mo : marge pour l'UTF-8 et l'enveloppe. */
export const LONGUEUR_MAX_IMPORT = 200_000;
export const MAX_LIGNES_IMPORT = 500;

export const importEntreprisesSchema = objet({
  /** Texte du fichier CSV, lu en UTF-8. */
  contenu: z
    .string({ error: erreurDeType("Choisissez un fichier CSV.") })
    .max(LONGUEUR_MAX_IMPORT, { error: "Le fichier est trop volumineux." })
    .refine((contenu) => contenu.trim() !== "", { error: "Le fichier est vide." }),
});

export const compteIdSchema = identifiantSchema;
