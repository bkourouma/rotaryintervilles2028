// Schémas des profils du comité. Module pur, importable côté formulaire.
//
// Modification PARTIELLE : un champ absent est inchangé ; vide ou `null`, il est effacé.
import { z } from "zod";

import {
  commissionSchema,
  effacable,
  identifiantSchema,
  rechercheTexteSchema,
} from "@/server/projet/validation/commun";
import {
  choix,
  emailSchema,
  erreurDeType,
  telephoneSchema,
} from "@/server/validation/commun";

import { CIVILITES, LONGUEURS_MAX } from "./constantes";

/** Borne de la saisie brute, avant nettoyage. */
const LONGUEUR_MAX_BRUTE = 10_000;
export const ANNEE_ROTARY_MIN = 1905;
export const ORDRE_MAX = 9999;

/**
 * Texte sans HTML (balises retirées, puis tout `<` ou `>` restant), sans caractère de
 * contrôle ni d'inversion du sens de lecture. Les retours à la ligne ne restent que si
 * `multiligne`.
 */
export function nettoyerTexte(saisie: string, multiligne = false): string {
  const propre = saisie
    .toWellFormed()
    .normalize("NFC")
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/<[^<>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/\t/g, " ")
    // `Cc` : contrôles ; `Cf` : inversions de sens et caractères invisibles.
    .replace(/(?!\n)[\p{Cc}\p{Cf}\uFFFD]/gu, "");
  if (!multiligne) return propre.replace(/\s+/g, " ").trim();
  return propre
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const COORDONNEES_INTERDITES =
  "N’indiquez pas de coordonnées dans ce champ\u00A0: il est affiché sur le site public.";

/** « @ », « (at) », « [at] ». */
const AROBASE = String.raw`(?:@|[(\[{]\s*[aA][tT]\s*[)\]}])`;
/** Un point, même espacé ; pas celui d'une fin de phrase (« @ Daloa. Puis »). */
const POINT = String.raw`(?:\.|\s+\.\s*|\.\s+(?=\p{Ll}))`;
const ADRESSE_EMAIL = new RegExp(
  String.raw`[\p{L}\p{N}._%+-]\s*${AROBASE}\s*[\p{L}\p{N}-]+(?:${POINT}[\p{L}\p{N}-]+)*${POINT}\p{L}{2,}`,
  "u",
);
const LIEN_WHATSAPP = /(?<![\p{L}\p{N}])wa\.me(?![\p{L}\p{N}])/iu;

/** Chiffres que ne séparent que des espaces ou des signes, sans aucune lettre. */
const SUITE_CHIFFRES = /\d(?:[\s.()/_,|:;·•*+=~\\\p{Pd}]*\d)*/gu;
const CHIFFRES_NUMERO = 10;

// Ce qu'une phrase écrit en chiffres. Aucun ne commence par un zéro, sauf une décimale et
// le jour d'une date : « 07 00 00 00 11 » ne se lit jamais ainsi.
const DATE = /(?:0?[1-9]|[12]\d|3[01])([/.-])(?:0?[1-9]|1[0-2])\1(?:19|20)\d{2}(?!\d)/y;
const MILLIERS = /[1-9]\d{0,2}([ .,])\d{3}(?:\1\d{3})*(?!\d)/y;
const ANNEE = /(?:19|20)\d{2}(?!\d)/y;
const DECIMALE = /(?:0|[1-9]\d{0,2})[.,]\d{1,2}(?!\d)/y;
const ENTIER = /[1-9]\d{0,8}(?!\d)/y;
/** De quoi séparer deux nombres dans une phrase : une ponctuation ET une espace. */
const PONCTUATION = /^(?=.*\s)(?=.*[^\s_])[^_]+$/su;
const MONNAIE = /^\s*(?:de\s+)?(?:f\s?cfa|francs?|xof|euros?|€|dollars?|\$)/iu;

/**
 * Matricule « AAAA 0000 0000 », seulement annoncé par le mot « matricule ». Les années dont le
 * troisième chiffre est 0 (2000-2009) restent refusées : les dix derniers chiffres formeraient
 * un numéro ivoirien.
 */
const MATRICULE = /^(?:19|20)[1-9]\d \d{4} \d{4}$/;
const ANNONCE_MATRICULE =
  /(?<![\p{L}\p{N}])matricule(?:\s+consulaire)?(?:\s*(?:n°|:))?\s*$/iu;

function lire(motif: RegExp, texte: string, position: number): string | null {
  motif.lastIndex = position;
  return motif.exec(texte)?.[0] ?? null;
}

/**
 * Vrai si la suite se lit ENTIÈREMENT comme des dates, des années et des nombres d'une
 * phrase : « 2024, 150 000 », « 2012, 2015, 2019 ». Plusieurs petits nombres ne passent que
 * s'ils ne peuvent pas former un numéro (« 27, 22, 44, 55, 66 »). `apres` : texte qui suit.
 */
function estRedactionnelle(suite: string, apres: string): boolean {
  const taille = (texte: string) => texte.replace(/\D/g, "").length;
  let position = 0;
  let entiers = 0;
  /** Chiffres lus hors dates et années. */
  let chiffres = 0;
  for (;;) {
    const milliers = lire(MILLIERS, suite, position);
    const annee = lire(ANNEE, suite, position);
    let lu = lire(DATE, suite, position) ?? milliers ?? annee;
    if (!lu) {
      lu = lire(DECIMALE, suite, position) ?? lire(ENTIER, suite, position);
      if (!lu) return false;
      entiers += 1;
      chiffres += taille(lu);
    } else if (lu === milliers) {
      chiffres += taille(lu);
      // Aussi long qu'un numéro : seulement un montant (« 1 500 000 000 FCFA »).
      const montant = position + lu.length === suite.length && MONNAIE.test(apres);
      if (taille(lu) >= CHIFFRES_NUMERO && !montant) return false;
    }
    if (entiers > 1 && chiffres >= CHIFFRES_NUMERO) return false;
    position += lu.length;
    if (position === suite.length) return true;

    const separateur = /^\D+/.exec(suite.slice(position))![0];
    position += separateur.length;
    const anneeSuivante = annee !== null && lire(ANNEE, suite, position) !== null;
    // « 2010-2024 » ; « En 2024 150 000 enfants ».
    const admis = anneeSuivante || (annee !== null && /^\s+$/.test(separateur));
    if (!admis && !PONCTUATION.test(separateur) && !separateur.includes("\n")) return false;
  }
}

/** Au moins 10 chiffres à la suite, sauf s'ils se lisent comme ceux d'une phrase. */
function contientNumero(texte: string): boolean {
  for (const { 0: suite, index } of texte.matchAll(SUITE_CHIFFRES)) {
    if (suite.replace(/\D/g, "").length < CHIFFRES_NUMERO) continue;
    const avant = texte.slice(0, index);
    if (MATRICULE.test(suite) && ANNONCE_MATRICULE.test(avant)) continue;
    const indicatif = /\+[\s(]*$/.test(avant);
    if (indicatif || !estRedactionnelle(suite, texte.slice(index + suite.length))) return true;
  }
  return false;
}

/** Ni adresse, ni numéro, ni lien WhatsApp : exigé des champs de texte, qui sont publics. */
export function sansCoordonnees(texte: string): boolean {
  // NFKC : les chiffres et « @ » de pleine largeur comptent aussi. Un émoji « chiffre »
  // est un chiffre suivi de signes invisibles.
  const lu = texte.normalize("NFKC").replace(/[\uFE0F\u20E3]/g, "");
  return (
    !ADRESSE_EMAIL.test(lu) &&
    !LIEN_WHATSAPP.test(lu) &&
    !contientNumero(lu)
  );
}

/** Champ PUBLIC. */
function champTexte(max: number, multiligne = false) {
  const tropLong = `Saisissez au plus ${max} caractères.`;
  return z
    .string({ error: erreurDeType() })
    .max(LONGUEUR_MAX_BRUTE, { error: tropLong, abort: true })
    .transform((saisie) => nettoyerTexte(saisie, multiligne))
    .pipe(
      z
        .string()
        .max(max, { error: tropLong })
        .refine(sansCoordonnees, { error: COORDONNEES_INTERDITES }),
    )
    .transform((texte) => texte || null)
    .nullable()
    .optional();
}

const ANNEE_INVALIDE = `Saisissez une année à partir de ${ANNEE_ROTARY_MIN}, sans dépasser l’année en cours.`;

const anneeSchema = z.preprocess(
  (valeur) =>
    typeof valeur === "string" && /^\s*\d{4}\s*$/.test(valeur) ? Number(valeur) : valeur,
  z
    .number({ error: erreurDeType(ANNEE_INVALIDE) })
    .int({ error: ANNEE_INVALIDE })
    .min(ANNEE_ROTARY_MIN, { error: ANNEE_INVALIDE })
    .refine((annee) => annee <= new Date().getFullYear(), { error: ANNEE_INVALIDE }),
);

const champsProfil = {
  civilite: effacable(choix(CIVILITES)),
  nom: champTexte(LONGUEURS_MAX.nom),
  prenoms: champTexte(LONGUEURS_MAX.prenoms),
  fonctionComite: champTexte(LONGUEURS_MAX.fonctionComite),
  clubRotary: champTexte(LONGUEURS_MAX.clubRotary),
  fonctionClub: champTexte(LONGUEURS_MAX.fonctionClub),
  classification: champTexte(LONGUEURS_MAX.classification),
  ville: champTexte(LONGUEURS_MAX.ville),
  biographie: champTexte(LONGUEURS_MAX.biographie, true),
  distinctions: champTexte(LONGUEURS_MAX.distinctions),
  anneeEntreeRotary: effacable(anneeSchema),
  telephone: effacable(telephoneSchema),
  emailContact: effacable(emailSchema),
  whatsapp: effacable(telephoneSchema),
};

export const profilSchema = z.object(champsProfil, { error: erreurDeType() });
export type SaisieProfil = z.output<typeof profilSchema>;

export const profilMembreSchema = z.object(
  { compteId: identifiantSchema, ...champsProfil },
  { error: erreurDeType() },
);

export const compteIdSchema = identifiantSchema;

const ORDRE_INVALIDE = `Saisissez un nombre entier de 0 à ${ORDRE_MAX}.`;

/** `ordre` vide ou `null` : le profil repasse après les profils ordonnés. */
export const ordreSchema = z.object(
  {
    compteId: identifiantSchema,
    ordre: z.preprocess(
      (valeur) => {
        if (typeof valeur !== "string") return valeur;
        if (valeur.trim() === "") return null;
        return /^\s*\d+\s*$/.test(valeur) ? Number(valeur) : valeur;
      },
      z
        .number({ error: erreurDeType(ORDRE_INVALIDE) })
        .int({ error: ORDRE_INVALIDE })
        .min(0, { error: ORDRE_INVALIDE })
        .max(ORDRE_MAX, { error: ORDRE_INVALIDE })
        .nullable(),
    ),
  },
  { error: erreurDeType() },
);

export const annuaireSchema = z.object(
  {
    nom: rechercheTexteSchema,
    commission: effacable(commissionSchema),
    club: rechercheTexteSchema,
  },
  { error: erreurDeType() },
);
export type FiltresAnnuaire = z.output<typeof annuaireSchema>;
