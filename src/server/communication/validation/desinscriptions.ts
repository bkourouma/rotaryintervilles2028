// Schémas des actions sur les désinscriptions. Module pur, importable côté formulaire.
import { z } from "zod";

import { nettoyerTexte, sansCoordonnees } from "@/server/profils/validation";
import { emailSchema, erreurDeType, telephoneSchema, texte } from "@/server/validation/commun";

/** Une adresse OU un numéro, sous sa forme normalisée (minuscules, ou E.164). */
export const contactSchema = z.string({ error: erreurDeType() }).transform((saisie, contexte) => {
  const lu = (saisie.includes("@") ? emailSchema : telephoneSchema).safeParse(saisie);
  if (lu.success) return lu.data;
  contexte.addIssue({ code: "custom", message: lu.error.issues[0].message });
  return z.NEVER;
});

export const desabonnementContactSchema = z.object({ contact: contactSchema });
export type DesabonnementContact = z.output<typeof desabonnementContactSchema>;

export const LONGUEUR_MAX_MOTIF_RETABLISSEMENT = 300;
export const MOTIF_AVEC_COORDONNEES =
  "N’indiquez ni adresse ni numéro dans le motif\u00A0: il est conservé dans le journal.";

// Règles PROPRES au motif (journal) : les champs publics gardent celles de `sansCoordonnees`.

/** « [at] », « (arobase) », « arobase » ; « at » seulement isolé entre deux espaces. */
const AROBASE_DEGUISEE =
  /\s*(?:[([{]\s*(?:at|arobase)\s*[)\]}]|(?<![\p{L}\p{N}])arobase(?![\p{L}\p{N}])|(?<=\s)at(?=\s))\s*/giu;
/** « [.] », « (point) » ; « point » et « dot » seulement isolés entre deux espaces. */
const POINT_DEGUISE =
  /\s*(?:[([{]\s*(?:\.|point|dot)\s*[)\]}]|(?<=\s)(?:point|dot)(?=\s))\s*/giu;

/** « O » mêlés à des chiffres, ou formant un mot à eux seuls (jamais le « o » d'un mot). */
const ZEROS_EN_LETTRES =
  /(?<![\dOo])(?=[Oo]*\d)[\dOo]+|(?<![\p{L}\p{N}])[Oo]+(?![\p{L}\p{N}])/gu;
/**
 * Chiffres que ne séparent que des espaces, des signes ou des émojis, sélecteurs de variante,
 * liants et touches (« 0️⃣ » : marques combinantes) compris.
 */
const SUITE_CHIFFRES =
  /\d(?:[\s.()[\]{}/_,'’|:;·•*+=~&#\\\p{Pd}\p{M}\p{Cf}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]*\d)*/gu;
const CHIFFRES_REFUSES = 8;
/** Une suite faite UNIQUEMENT de dates JJ/MM/AAAA, JJ-MM-AAAA ou JJ.MM.AAAA entières. */
const SUITE_DE_DATES =
  /^(?:0[1-9]|[12]\d|3[01])([/.-])(?:0[1-9]|1[0-2])\1(?:19|20)\d\d(?:\D+(?:0[1-9]|[12]\d|3[01])([/.-])(?:0[1-9]|1[0-2])\2(?:19|20)\d\d)*$/u;

/** Petit nombre isolé en fin de suite : « , 2 » ou « ; 12 ». */
const NOMBRE_ISOLE = /\s*[,;]\s*\d{1,2}$/u;
/** Ce qui doit suivre ce nombre : une espace puis un mot fait de lettres. */
const MOT_SUIVANT = /^\s+\p{L}+(?![\p{L}\p{N}])/u;

/**
 * Retire les suites de dates, avec le petit nombre isolé qui les suit (« le 12/03/2026,
 * 2 messages »), sauf après un « + » : ce serait un indicatif.
 */
const sansDates = (texte: string) =>
  texte.replace(SUITE_CHIFFRES, (suite, position: number) => {
    if (/\+[\s(]*$/.test(texte.slice(0, position))) return suite;
    const dates = MOT_SUIVANT.test(texte.slice(position + suite.length))
      ? suite.replace(NOMBRE_ISOLE, "")
      : suite;
    return SUITE_DE_DATES.test(dates) ? "date" : suite;
  });

/**
 * Plus strict que `sansCoordonnees` : refuse aussi une adresse déguisée et toute suite de
 * 8 chiffres ou plus, hors suite faite de seules dates entières. Les mots « at », « point » et
 * « dot » ne comptent que s'ils forment ensemble une adresse : le point seul ne déclenche rien.
 */
function sansCoordonneesDansMotif(motif: string): boolean {
  const lu = motif.normalize("NFKC").replace(/[\uFE0F\u20E3]/g, "");
  const adresseRevelee = lu.replace(AROBASE_DEGUISEE, "@").replace(POINT_DEGUISE, ".");
  const chiffres = lu.replace(ZEROS_EN_LETTRES, (suite) => suite.replace(/[Oo]/g, "0"));
  return (
    sansCoordonnees(sansDates(lu)) &&
    sansCoordonnees(sansDates(adresseRevelee)) &&
    !(sansDates(chiffres).match(SUITE_CHIFFRES) ?? []).some(
      (suite) => suite.replace(/\D/g, "").length >= CHIFFRES_REFUSES,
    )
  );
}

/** Le numéro à rétablir, même écrit sans son indicatif. */
const citeLeNumero = (motif: string, contact: string) =>
  !contact.includes("@") &&
  motif.normalize("NFKC").replace(/\D/g, "").includes(contact.slice(-8));

export const retablissementContactSchema = z
  .object({
    contact: contactSchema,
    motif: z
      .string({ error: erreurDeType() })
      .transform((saisie) => nettoyerTexte(saisie))
      .pipe(texte(3, LONGUEUR_MAX_MOTIF_RETABLISSEMENT))
      .refine(sansCoordonneesDansMotif, { error: MOTIF_AVEC_COORDONNEES }),
  })
  // Un motif déjà refusé ci-dessus ne reçoit pas le message une seconde fois.
  .refine(({ contact, motif }) => !sansCoordonneesDansMotif(motif) || !citeLeNumero(motif, contact), {
    error: MOTIF_AVEC_COORDONNEES,
    path: ["motif"],
  });
export type RetablissementContact = z.output<typeof retablissementContactSchema>;
