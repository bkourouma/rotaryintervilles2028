// Schémas des comptes du comité. Module pur, importable côté formulaire.
import { z } from "zod";

import { CHAMP_OBLIGATOIRE, choix, emailSchema, erreurDeType, facultatif, texte } from "./commun";
import { ROLES_COMITE } from "./constantes";

export const LONGUEUR_MIN_MOT_DE_PASSE = 12;
export const LONGUEUR_MAX_MOT_DE_PASSE = 1024;

/** Mot de passe existant. Pas de `trim` : les espaces en font partie. */
const motDePasseSaisi = z
  .string({ error: erreurDeType() })
  .min(1, { error: CHAMP_OBLIGATOIRE, abort: true })
  .max(LONGUEUR_MAX_MOT_DE_PASSE, {
    error: `Saisissez au plus ${LONGUEUR_MAX_MOT_DE_PASSE} caractères.`,
  });

/** Mot de passe choisi. Les espaces en bordure ne comptent pas dans la longueur. */
export const nouveauMotDePasseSchema = motDePasseSaisi
  .refine((valeur) => !/[\p{Cc}\uFFFD]/u.test(valeur), {
    error: "Le mot de passe contient un caractère non pris en charge.",
  })
  .refine(
    (valeur) => [...valeur.normalize("NFC").trim()].length >= LONGUEUR_MIN_MOT_DE_PASSE,
    { error: `Choisissez un mot de passe d'au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.` },
  );

export const connexionSchema = z.object(
  { email: emailSchema, motDePasse: motDePasseSaisi },
  { error: erreurDeType() },
);

export const identiteCompteSchema = z.object(
  { email: emailSchema, nom: texte(2, 100), role: facultatif(choix(ROLES_COMITE)) },
  { error: erreurDeType() },
);

export const creationCompteSchema = identiteCompteSchema.extend({
  motDePasse: nouveauMotDePasseSchema,
});
export type CreationCompte = z.output<typeof creationCompteSchema>;

export const changementMotDePasseSchema = z.object(
  { ancienMotDePasse: motDePasseSaisi, nouveauMotDePasse: nouveauMotDePasseSchema },
  { error: erreurDeType() },
);
export type ChangementMotDePasse = z.output<typeof changementMotDePasseSchema>;
