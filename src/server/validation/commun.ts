// Schémas élémentaires partagés. Module pur, importable côté formulaire.
import { z } from "zod";

export const CHAMP_OBLIGATOIRE = "Ce champ est obligatoire.";

/** Message pour un champ manquant ou d'un type inattendu. */
export function erreurDeType(message = "La valeur saisie n’est pas valide.") {
  return (probleme: { input?: unknown }) =>
    probleme.input === undefined || probleme.input === null ? CHAMP_OBLIGATOIRE : message;
}

/** Texte obligatoire, débarrassé des espaces en bordure. */
export function texte(min: number, max: number) {
  return z
    .string({ error: erreurDeType() })
    .trim()
    .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
    .min(min, { error: `Saisissez au moins ${min} caractères.` })
    .max(max, { error: `Saisissez au plus ${max} caractères.` });
}

function videEnAbsent(valeur: unknown): unknown {
  if (valeur === null) return undefined;
  if (typeof valeur === "string" && valeur.trim() === "") return undefined;
  return valeur;
}

/** Rend un champ facultatif : chaîne vide ou `null` valent « absent ». */
export function facultatif<T extends z.ZodType>(schema: T) {
  return z.preprocess(videEnAbsent, schema.optional()).optional();
}

/** Valeur choisie dans une liste fermée. */
export function choix<const T extends readonly [string, ...string[]]>(valeurs: T) {
  return z.enum(valeurs, { error: erreurDeType("Choisissez une valeur dans la liste.") });
}

/** Case à cocher : absente vaut « non » ; accepte les valeurs d'un formulaire HTML. */
export const caseACocherSchema = z.preprocess(
  (valeur) => {
    if (valeur === "on" || valeur === "true") return true;
    if (valeur === "" || valeur === "false" || valeur === null) return false;
    return valeur;
  },
  z.boolean({ error: erreurDeType() }).default(false),
);

const TELEPHONE_INVALIDE =
  "Saisissez un numéro ivoirien à 10 chiffres (ex. 07 00 00 00 00) ou, pour un autre pays, le numéro précédé de «\u00A0+\u00A0» ou «\u00A000\u00A0» et de l’indicatif (ex. +33 6 00 00 00 00).";
const MOTIF_IVOIRIEN = /^(?:225)?(\d{10})$/;
const MOTIF_INTERNATIONAL = /^(?:\+|00)(\d+)$/;
// E.164 : indicatif ne commençant pas par 0, 8 à 15 chiffres au total.
const MOTIF_E164 = /^[1-9]\d{7,14}$/;

function normaliserTelephone(saisie: string): string | null {
  const compact = saisie.replace(/[\s.\-()]/g, "");
  const chiffres = MOTIF_INTERNATIONAL.exec(compact)?.[1];
  // Sans « + » ni « 00 », seules les formes ivoiriennes : aucun indicatif deviné.
  if (chiffres === undefined) {
    const local = MOTIF_IVOIRIEN.exec(compact)?.[1];
    return local ? `+225${local}` : null;
  }
  if (chiffres.startsWith("225")) {
    return /^225\d{10}$/.test(chiffres) ? `+${chiffres}` : null;
  }
  // « +33 (0)6… » : le zéro national fausserait le numéro, on le fait corriger.
  if (/\(\s*0\s*\)/.test(saisie)) return null;
  return MOTIF_E164.test(chiffres) ? `+${chiffres}` : null;
}

/**
 * Numéro de tout pays, normalisé au format E.164 (`+…`). Le +225 est le défaut
 * et compte toujours exactement 10 chiffres après l'indicatif.
 */
export const telephoneSchema = z
  .string({ error: erreurDeType(TELEPHONE_INVALIDE) })
  .trim()
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .transform((saisie, contexte) => {
    const numero = normaliserTelephone(saisie);
    if (!numero) {
      contexte.addIssue({ code: "custom", message: TELEPHONE_INVALIDE });
      return z.NEVER;
    }
    return numero;
  });

const EMAIL_INVALIDE = "Saisissez une adresse e-mail valide.";

export const emailSchema = z
  .string({ error: erreurDeType(EMAIL_INVALIDE) })
  .trim()
  .toLowerCase()
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .max(254, { error: "L’adresse e-mail est trop longue.", abort: true })
  .pipe(z.email({ error: EMAIL_INVALIDE }));

/** Référence de dossier ou de club, en majuscules. */
export const referenceSchema = z
  .string({ error: erreurDeType() })
  .trim()
  .toUpperCase()
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .max(20, { error: "Cette référence n’est pas valide." });
