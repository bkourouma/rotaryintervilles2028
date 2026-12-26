// Validation des filtres et identifiants de l'espace du comité.
import { z } from "zod";

import { choix, erreurDeType, facultatif, referenceSchema, texte } from "@/server/validation/commun";
import {
  CODES_FORMULE,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

export const PAR_PAGE_DEFAUT = 25;
export const PAR_PAGE_MAX = 100;

const PAGE_INVALIDE = "Ce numéro de page n’est pas valide.";
const TAILLE_INVALIDE = `Le nombre de lignes par page va de 1 à ${PAR_PAGE_MAX}.`;

const champsPagination = {
  page: z.coerce
    .number({ error: PAGE_INVALIDE })
    .int({ error: PAGE_INVALIDE })
    .min(1, { error: PAGE_INVALIDE })
    .max(100_000, { error: PAGE_INVALIDE })
    .default(1),
  parPage: z.coerce
    .number({ error: TAILLE_INVALIDE })
    .int({ error: TAILLE_INVALIDE })
    .min(1, { error: TAILLE_INVALIDE })
    .max(PAR_PAGE_MAX, { error: TAILLE_INVALIDE })
    .default(PAR_PAGE_DEFAUT),
};

const texteLibre = facultatif(texte(1, 100));

export const paginationSchema = z.object(champsPagination, { error: erreurDeType() });

export const filtresDossiersSchema = z.object(
  {
    statut: facultatif(choix(STATUTS_DOSSIER)),
    formule: facultatif(choix(CODES_FORMULE)),
    typeDossier: facultatif(choix(TYPES_DOSSIER)),
    club: texteLibre,
    recherche: texteLibre,
    ...champsPagination,
  },
  { error: erreurDeType() },
);
export type FiltresDossiers = z.output<typeof filtresDossiersSchema>;

export const filtresClubsSchema = z.object(
  {
    statut: facultatif(choix(STATUTS_DOSSIER)),
    club: texteLibre,
    recherche: texteLibre,
    ...champsPagination,
  },
  { error: erreurDeType() },
);
export type FiltresClubs = z.output<typeof filtresClubsSchema>;

export const referenceAdminSchema = referenceSchema;

const IDENTIFIANT_INVALIDE = "Cet identifiant n’est pas valide.";
export const identifiantSchema = z
  .string({ error: erreurDeType(IDENTIFIANT_INVALIDE) })
  .regex(/^[A-Za-z0-9_-]{1,64}$/, { error: IDENTIFIANT_INVALIDE });

export const motifSchema = facultatif(texte(1, 500));
