import { createHmac } from "node:crypto";

export const LONGUEUR_MIN_SECRET = 32;

export type ConfigurationAuth =
  | { valide: true; cle: Buffer }
  | { valide: false; motif: string };

/**
 * Lit la configuration à chaque appel. Le motif de refus est destiné aux
 * journaux du serveur : il ne contient aucune valeur secrète.
 */
export function lireConfiguration(): ConfigurationAuth {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.trim().length < LONGUEUR_MIN_SECRET) {
    return {
      valide: false,
      motif: `SESSION_SECRET doit compter au moins ${LONGUEUR_MIN_SECRET} caractères`,
    };
  }
  // Clé propre à l'espace du comité ; changer le secret révoque toutes les sessions.
  return { valide: true, cle: createHmac("sha256", secret).update("comite").digest() };
}
