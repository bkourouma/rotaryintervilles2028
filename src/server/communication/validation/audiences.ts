// Schémas de la cible d'une campagne et de ses filtres. Module pur, importable côté
// formulaire.
//
// La sortie s'enregistre telle quelle dans `Campagne.filtres` et se relit avec le même
// schéma. Un filtre absent ne filtre pas ; une liste retient l'une quelconque de ses valeurs.
//
// Objets STRICTS : un filtre mal nommé est refusé. Ignoré en silence, il élargirait l'envoi.
import { z } from "zod";

import { commissionSchema } from "@/server/projet/validation/commun";
import { choix, erreurDeType, facultatif, texte } from "@/server/validation/commun";
import {
  CODES_FORMULE,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  QUALITES,
  ROLES_COMITE,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

import { TYPES_CIBLE } from "../constantes";

/** À qui écrire dans les dossiers retenus par les filtres. */
export const DESTINATAIRES_INSCRITS = ["TOUS", "PARTICIPANTS", "PAYEURS"] as const;
export type DestinatairesInscrits = (typeof DESTINATAIRES_INSCRITS)[number];
export const LIBELLES_DESTINATAIRES_INSCRITS: Record<DestinatairesInscrits, string> = {
  TOUS: "Participants et payeurs",
  PARTICIPANTS: "Participants",
  PAYEURS: "Payeurs seulement",
};

const VALEUR_INVALIDE = "La valeur saisie n'est pas valide.";
const CHOIX_INVALIDE = "Choisissez une valeur dans la liste.";

/** Valeurs sans doublon ; accepte une valeur seule. Vide : pas de filtre. */
function listeDe<const T extends readonly [string, ...string[]]>(valeurs: T) {
  return z.preprocess(
    (valeur) => {
      if (valeur === undefined || valeur === null || valeur === "") return [];
      return typeof valeur === "string" ? [valeur] : valeur;
    },
    z
      .array(choix(valeurs), { error: VALEUR_INVALIDE })
      .transform((choisies) => [...new Set(choisies)]),
  );
}

/** `true`, `false` ou absent (indifférent). Une case décochée doit donc être omise. */
const ouiNonSchema = facultatif(
  z.preprocess((valeur) => {
    if (valeur === "true") return true;
    if (valeur === "false") return false;
    return valeur;
  }, z.boolean({ error: VALEUR_INVALIDE })),
);

const statutsSchema = listeDe(STATUTS_DOSSIER);

/**
 * Les filtres portant sur une personne retiennent les participants. Un payeur est retenu
 * si l'un des participants de son dossier l'est.
 */
export const cibleInscritsSchema = z.strictObject(
  {
    type: z.literal("INSCRITS"),
    destinataires: choix(DESTINATAIRES_INSCRITS).default("TOUS"),
    /** Vide : tous sauf ANNULE, qui doit être demandé. */
    statuts: statutsSchema,
    typeDossier: facultatif(choix(TYPES_DOSSIER)),
    formules: listeDe(CODES_FORMULE),
    qualites: listeDe(QUALITES),
    /** Texte contenu dans le nom du club, sans casse ni accents. */
    club: facultatif(texte(1, 100)),
    joursArrivee: listeDe(JOURS_ARRIVEE),
    hebergements: listeDe(HEBERGEMENTS),
    besoinNavette: ouiNonSchema,
    sortieAgroforesterie: ouiNonSchema,
    apresMidiBogats: ouiNonSchema,
  },
  { error: erreurDeType() },
);

export const cibleClubsSchema = z.strictObject(
  {
    type: z.literal("CLUBS"),
    /** Statut de la cotisation. Vide : tous sauf ANNULE, qui doit être demandé. */
    statuts: statutsSchema,
  },
  { error: erreurDeType() },
);

const COMITE = { type: z.literal("COMITE") };
const strict = <T extends z.ZodRawShape>(champs: T) =>
  z.strictObject(champs, { error: erreurDeType() });

/** Comptes ACTIFS du comité. */
export const cibleComiteSchema = z.discriminatedUnion(
  "selection",
  [
    strict({ ...COMITE, selection: z.literal("TOUS") }),
    strict({
      ...COMITE,
      selection: z.literal("COMMISSION"),
      commission: commissionSchema,
    }),
    strict({ ...COMITE, selection: z.literal("RESPONSABLES") }),
    strict({ ...COMITE, selection: z.literal("ROLE"), role: choix(ROLES_COMITE) }),
  ],
  { error: CHOIX_INVALIDE },
);

export const cibleAudienceSchema = z.discriminatedUnion(
  "type",
  [cibleInscritsSchema, cibleClubsSchema, cibleComiteSchema],
  { error: CHOIX_INVALIDE },
);

export const typeCibleSchema = choix(TYPES_CIBLE);

export type CibleInscrits = z.output<typeof cibleInscritsSchema>;
export type CibleClubs = z.output<typeof cibleClubsSchema>;
export type CibleComite = z.output<typeof cibleComiteSchema>;
export type CibleAudience = z.output<typeof cibleAudienceSchema>;

export type SelectionComite = CibleComite["selection"];
export const LIBELLES_SELECTION_COMITE: Record<SelectionComite, string> = {
  TOUS: "Tout le comité",
  COMMISSION: "Une commission",
  RESPONSABLES: "Les responsables de commission",
  ROLE: "Un rôle",
};
