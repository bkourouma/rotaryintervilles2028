// Schémas élémentaires des entreprises et des contacts. Module pur, importable côté
// formulaire.
import { z } from "zod";

import { erreurDeType, texte } from "@/server/validation/commun";

export const LONGUEUR_MAX_URL = 300;

const SITE_INVALIDE =
  "Saisissez une adresse complète commençant par http:// ou https://, sans identifiant ni mot de passe.";

/** `null` si ce n'est pas une adresse web sûre ; sinon l'adresse normalisée. */
export function normaliserSiteWeb(saisie: string): string | null {
  if (!/^https?:\/\//i.test(saisie) || /[\s\\]/.test(saisie)) return null;
  let url: URL;
  try {
    url = new URL(saisie);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.hostname === "") return null;
  return url.href;
}

/** Adresse `http` ou `https` seulement : elle devient un lien sur le site public. */
export const siteWebSchema = z
  .string({ error: erreurDeType(SITE_INVALIDE) })
  .trim()
  .max(LONGUEUR_MAX_URL, { error: `Saisissez au plus ${LONGUEUR_MAX_URL} caractères.` })
  .transform((saisie, contexte) => {
    const adresse = normaliserSiteWeb(saisie);
    if (!adresse) {
      contexte.addIssue({ code: "custom", message: SITE_INVALIDE });
      return z.NEVER;
    }
    return adresse;
  });

export const raisonSocialeSchema = texte(2, 150).refine(
  (valeur) => /[\p{L}\p{N}]/u.test(valeur),
  { error: "Le nom doit contenir au moins une lettre ou un chiffre." },
);
export const nomPublicSchema = texte(2, 150);
export const secteurSchema = texte(2, 80);
export const adresseSchema = texte(2, 300);
export const notesSchema = texte(1, 5000);

export const nomContactSchema = texte(2, 120);
export const prenomsContactSchema = texte(1, 120);
export const fonctionContactSchema = texte(2, 80);

export const motifEtapeSchema = texte(3, 500);
