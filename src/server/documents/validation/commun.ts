// Schémas élémentaires de la bibliothèque de documents. Module pur, importable côté
// formulaire. Titres, étiquettes, dates et identifiants : voir
// `src/server/projet/validation/commun.ts`.
import { z } from "zod";

import { IDS_COMMISSION, type CommissionId } from "@/server/projet/referentiel";
import { choix, erreurDeType, texte } from "@/server/validation/commun";

import { ESPACE_COMMUN, STATUTS_DOCUMENT, VISIBILITES_DOCUMENT } from "../constantes";

export const statutDocumentSchema = choix(STATUTS_DOCUMENT);
export const visibiliteDocumentSchema = choix(VISIBILITES_DOCUMENT);

/** « commun » ou identifiant de commission ; la sortie est la valeur de `commission` en base. */
export const espaceSchema = z
  .enum([ESPACE_COMMUN, ...IDS_COMMISSION], {
    error: erreurDeType("Choisissez un espace dans la liste."),
  })
  .transform((espace): CommissionId | null => (espace === ESPACE_COMMUN ? null : espace));

/** Simple libellé en base, jamais un chemin ; « / » est refusé car il prête à confusion. */
export const nomDossierSchema = texte(1, 80).refine((nom) => !/[\p{Cc}/\\]/u.test(nom), {
  error: "Le nom d’un dossier ne peut pas contenir «\u00A0/\u00A0» ni «\u00A0\\\u00A0».",
});

export const noteVersionSchema = texte(1, 500);
