// Schémas élémentaires du module de gestion de projet. Module pur, importable côté
// formulaire. Les schémas d'un domaine vont dans `validation/<domaine>.ts`.
import { z } from "zod";

import { normaliser } from "@/server/admin/recherche";
import { identifiantSchema } from "@/server/admin/schemas";
import {
  CHAMP_OBLIGATOIRE,
  choix,
  erreurDeType,
  facultatif,
  texte,
} from "@/server/validation/commun";

import {
  PRIORITES_ACTIVITE,
  ROLES_COMMISSION,
  STATUTS_ACTIVITE,
  STATUTS_COMPTE_RENDU,
  STATUTS_DEPENSE,
  STATUTS_JALON,
} from "../constantes";
import { estJour, estMois } from "../dates";
import { IDS_COMMISSION } from "../referentiel";

export { identifiantSchema, paginationSchema } from "@/server/admin/schemas";
export {
  caseACocherSchema,
  CHAMP_OBLIGATOIRE,
  choix,
  erreurDeType,
  facultatif,
  texte,
} from "@/server/validation/commun";

/**
 * Champ d'une modification partielle : absent = inchangé (`undefined`), chaîne vide ou
 * `null` = effacé (`null`). À la création, utilisez plutôt `facultatif`.
 */
export function effacable<T extends z.ZodType>(schema: T) {
  return z
    .preprocess(
      (valeur) => (typeof valeur === "string" && valeur.trim() === "" ? null : valeur),
      schema.nullable().optional(),
    )
    .optional();
}

// --- Valeurs fermées ---

export const commissionSchema = z.enum(IDS_COMMISSION, {
  error: erreurDeType("Choisissez une commission dans la liste."),
});
export const roleCommissionSchema = choix(ROLES_COMMISSION);
export const prioriteSchema = choix(PRIORITES_ACTIVITE);
export const statutActiviteSchema = choix(STATUTS_ACTIVITE);
export const statutJalonSchema = choix(STATUTS_JALON);
export const statutCompteRenduSchema = choix(STATUTS_COMPTE_RENDU);
export const statutDepenseSchema = choix(STATUTS_DEPENSE);

// --- Textes ---

export const LONGUEUR_MAX_TITRE = 150;
export const LONGUEUR_MAX_TEXTE_LONG = 5000;

export const titreSchema = texte(2, LONGUEUR_MAX_TITRE);
export const texteLongSchema = texte(1, LONGUEUR_MAX_TEXTE_LONG);
export const motifBlocageSchema = texte(3, 500);

// --- Dates ---

const ANNEE_MIN = 2020;
const ANNEE_MAX = 2040;
const DATE_INVALIDE = "Saisissez une date valide, au format AAAA-MM-JJ.";
const MOIS_INVALIDE = "Saisissez un mois valide, au format AAAA-MM.";

const anneeAdmise = (valeur: string) => {
  const annee = Number(valeur.slice(0, 4));
  return annee >= ANNEE_MIN && annee <= ANNEE_MAX;
};
const ANNEE_INVALIDE = `L'année doit être comprise entre ${ANNEE_MIN} et ${ANNEE_MAX}.`;

/** Jour « AAAA-MM-JJ » existant (valeur d'un champ `<input type="date">`). */
export const dateSchema = z
  .string({ error: erreurDeType(DATE_INVALIDE) })
  .trim()
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .refine(estJour, { error: DATE_INVALIDE, abort: true })
  .refine(anneeAdmise, { error: ANNEE_INVALIDE });

/** Mois « AAAA-MM » (valeur d'un champ `<input type="month">`). */
export const moisSchema = z
  .string({ error: erreurDeType(MOIS_INVALIDE) })
  .trim()
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .refine(estMois, { error: MOIS_INVALIDE, abort: true })
  .refine(anneeAdmise, { error: ANNEE_INVALIDE });

/** Intervalle de jours inclus, `du` ne suivant pas `au`. */
export const intervalleSchema = z
  .object({ du: dateSchema, au: dateSchema }, { error: erreurDeType() })
  .refine(({ du, au }) => du <= au, {
    error: "La date de fin doit suivre la date de début.",
    path: ["au"],
  });

/**
 * Échéance d'un jalon. La sortie correspond aux trois colonnes de `Jalon` : ce qui n'a
 * pas de sens pour la précision choisie vaut `null`.
 */
export const echeanceJalonSchema = z
  .discriminatedUnion(
    "precision",
    [
      z.object({ precision: z.literal("JOUR"), echeance: dateSchema }),
      z.object({ precision: z.literal("MOIS"), echeance: moisSchema }),
      z.object({ precision: z.literal("SANS_DATE"), periode: texte(1, 60) }),
    ],
    { error: "Choisissez une valeur dans la liste." },
  )
  .transform((valeur) =>
    valeur.precision === "SANS_DATE"
      ? { precision: valeur.precision, echeance: null, periode: valeur.periode }
      : { precision: valeur.precision, echeance: valeur.echeance, periode: null },
  );

// --- Nombres ---

const chiffresEnNombre = (motif: RegExp) => (valeur: unknown) => {
  if (typeof valeur !== "string") return valeur;
  const saisie = valeur.trim();
  if (saisie === "") return undefined;
  return motif.test(saisie) ? Number(saisie.replace(/\s/g, "")) : saisie;
};

const POURCENTAGE_INVALIDE = "Saisissez un nombre entier de 0 à 100.";

/** Accepte un nombre ou une chaîne de chiffres. */
export const pourcentageSchema = z.preprocess(
  chiffresEnNombre(/^\d{1,3}$/),
  z
    .number({ error: erreurDeType(POURCENTAGE_INVALIDE) })
    .int({ error: POURCENTAGE_INVALIDE })
    .min(0, { error: POURCENTAGE_INVALIDE })
    .max(100, { error: POURCENTAGE_INVALIDE }),
);

/** Borne technique : au-delà, la saisie est une erreur (et un `Int` Prisma déborderait). */
export const MONTANT_MAX_FCFA = 1_000_000_000;

function montant(minimum: number) {
  const invalide = `Saisissez un montant entier en FCFA, de ${minimum} à 1 000 000 000, sans décimale.`;
  return z.preprocess(
    // Chiffres seuls ou groupés par trois, espaces insécables compris. Point et virgule
    // sont refusés : « 1.500 » peut se lire de deux façons.
    chiffresEnNombre(/^(?:\d+|\d{1,3}(?:[ \u00A0\u202F]\d{3})+)$/),
    z
      .number({ error: erreurDeType(invalide) })
      .int({ error: invalide })
      .min(minimum, { error: invalide })
      .max(MONTANT_MAX_FCFA, { error: invalide }),
  );
}

/** Montant d'une dépense : au moins 1 FCFA. */
export const montantFcfaSchema = montant(1);
/** Montant prévu d'une ligne de budget : 0 admis (poste ouvert sans prévision). */
export const montantPrevuFcfaSchema = montant(0);

// --- Listes ---

/** Liste d'identifiants sans doublon ; absente vaut vide. */
export function identifiantsSchema(maximum = 50) {
  return z
    .array(identifiantSchema, { error: "La valeur saisie n'est pas valide." })
    .max(maximum, { error: `Choisissez au plus ${maximum} éléments.` })
    .transform((ids) => [...new Set(ids)])
    .default([]);
}

/** Clé de comparaison d'une étiquette (`EtiquetteActivite.cle`), sans casse ni accents. */
export const cleEtiquette = normaliser;

export const MAX_ETIQUETTES = 10;

/** Étiquettes libres, prêtes à enregistrer ; la première écriture l'emporte sur ses doublons. */
export const etiquettesSchema = z
  .array(
    texte(1, 40).refine((libelle) => cleEtiquette(libelle) !== "", {
      error: "La valeur saisie n'est pas valide.",
    }),
    { error: "La valeur saisie n'est pas valide." },
  )
  .max(MAX_ETIQUETTES, { error: `Saisissez au plus ${MAX_ETIQUETTES} étiquettes.` })
  .transform((libelles) => {
    const parCle = new Map<string, { cle: string; libelle: string }>();
    for (const libelle of libelles) {
      const cle = cleEtiquette(libelle);
      if (!parCle.has(cle)) parCle.set(cle, { cle, libelle });
    }
    return [...parCle.values()];
  })
  .default([]);

/** Recherche en texte libre ; vide = absente. */
export const rechercheTexteSchema = facultatif(texte(1, 100));
