// Schémas d'un contenu de message et d'un modèle. Module pur, importable côté formulaire.
import { z } from "zod";

import { identifiantSchema } from "@/server/admin/schemas";
import { choix, erreurDeType, facultatif, texte } from "@/server/validation/commun";

import { CANAUX_MESSAGE, CATEGORIES_MESSAGE } from "../constantes";
import { variablesInconnues } from "../modeles/rendu";
import { VARIABLES_MESSAGE } from "../modeles/variables";

export const LONGUEUR_MAX_OBJET = 200;
export const LONGUEUR_MAX_CORPS = 4000;

export const MESSAGES_CONTENU = {
  OBJET_OBLIGATOIRE: "Un e-mail a besoin d’un objet.",
  OBJET_UNE_LIGNE: "L’objet tient sur une seule ligne, sans caractère spécial de contrôle.",
  CORPS_CONTROLE: "Le texte contient des caractères de contrôle non admis.",
  ACCOLADES: "Une variable s’écrit entre doubles accolades, ouvertes et fermées\u00A0: {{prenom}}.",
  LIEN_PRATIQUE: "Le lien de désabonnement est réservé aux messages d’information.",
  META_INCOMPLET: "Indiquez à la fois le nom et la langue du modèle Meta.",
  META_NOM: "Le nom d’un modèle Meta ne contient que des minuscules, des chiffres et «\u00A0_\u00A0».",
  META_LANGUE: "Saisissez un code de langue, par exemple «\u00A0fr\u00A0» ou «\u00A0fr_FR\u00A0».",
} as const;

export const messageVariablesInconnues = (noms: string[]) =>
  `Variables inconnues\u00A0: ${noms.map((nom) => `{{${nom}}}`).join(", ")}. ` +
  `Variables admises\u00A0: ${VARIABLES_MESSAGE.map((nom) => `{{${nom}}}`).join(", ")}.`;

/** Contrôlé AVANT le retrait des espaces : un saut de ligne final est aussi refusé. */
const objetSchema = z
  .string({ error: erreurDeType() })
  .refine((v) => !/[\p{Cc}\u2028\u2029]/u.test(v), { error: MESSAGES_CONTENU.OBJET_UNE_LIGNE })
  .pipe(texte(1, LONGUEUR_MAX_OBJET));

/** Les retours à la ligne sont convertis AVANT de compter : « \r\n » vaut un caractère. */
export const corpsBorne = z
  .string({ error: erreurDeType() })
  .transform((corps) => corps.replace(/\r\n?/g, "\n"))
  .pipe(texte(1, LONGUEUR_MAX_CORPS));

const corpsSchema = corpsBorne
  .refine((corps) => !/(?![\n\t])\p{Cc}/u.test(corps), { error: MESSAGES_CONTENU.CORPS_CONTROLE });

export const champsContenu = {
  canal: choix(CANAUX_MESSAGE),
  categorie: choix(CATEGORIES_MESSAGE),
  objet: facultatif(objetSchema),
  corps: corpsSchema,
};

type Contenu = z.output<z.ZodObject<typeof champsContenu>>;

export function controlerContenu(
  { canal, categorie, objet, corps }: Contenu,
  contexte: z.RefinementCtx,
): void {
  const refuser = (champ: string, message: string) =>
    contexte.addIssue({ code: "custom", path: [champ], message });
  if (canal === "EMAIL" && objet === undefined) {
    refuser("objet", MESSAGES_CONTENU.OBJET_OBLIGATOIRE);
  }
  for (const [champ, valeur] of [
    ["objet", canal === "EMAIL" ? (objet ?? "") : ""],
    ["corps", corps],
  ]) {
    const inconnues = variablesInconnues(valeur);
    if (inconnues.length) refuser(champ, messageVariablesInconnues(inconnues));
    else if (valeur.replace(/\{\{[^{}]*\}\}/g, "").includes("{{")) {
      refuser(champ, MESSAGES_CONTENU.ACCOLADES);
    }
    if (categorie === "PRATIQUE" && /\{\{\s*lienDesabonnement\s*\}\}/.test(valeur)) {
      refuser(champ, MESSAGES_CONTENU.LIEN_PRATIQUE);
    }
  }
}

const champsModele = {
  nom: texte(2, 100),
  ...champsContenu,
  modeleMetaNom: facultatif(
    texte(1, 512).regex(/^[a-z0-9_]+$/, { error: MESSAGES_CONTENU.META_NOM }),
  ),
  modeleMetaLangue: facultatif(
    texte(2, 6).regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, { error: MESSAGES_CONTENU.META_LANGUE }),
  ),
};

type Modele = z.output<z.ZodObject<typeof champsModele>>;

function controlerModele(modele: Modele, contexte: z.RefinementCtx): void {
  controlerContenu(modele, contexte);
  const { canal, modeleMetaNom, modeleMetaLangue } = modele;
  if (canal === "WHATSAPP" && !modeleMetaNom !== !modeleMetaLangue) {
    contexte.addIssue({
      code: "custom",
      path: [modeleMetaNom ? "modeleMetaLangue" : "modeleMetaNom"],
      message: MESSAGES_CONTENU.META_INCOMPLET,
    });
  }
}

/** Les champs sans objet pour le canal sont effacés. */
function enColonnes<T extends Modele>({ objet, modeleMetaNom, modeleMetaLangue, ...reste }: T) {
  const email = reste.canal === "EMAIL";
  return {
    ...reste,
    objet: email ? (objet ?? null) : null,
    modeleMetaNom: email ? null : (modeleMetaNom ?? null),
    modeleMetaLangue: email ? null : (modeleMetaLangue ?? null),
  };
}

export const creationModeleSchema = z
  .object(champsModele, { error: erreurDeType() })
  .superRefine(controlerModele)
  .transform(enColonnes);

/** Remplacement complet : un champ facultatif absent est effacé. */
export const modificationModeleSchema = z
  .object({ id: identifiantSchema, ...champsModele }, { error: erreurDeType() })
  .superRefine(controlerModele)
  .transform(enColonnes);

export const modeleIdSchema = identifiantSchema;

export type DonneesModele = z.output<typeof creationModeleSchema>;
