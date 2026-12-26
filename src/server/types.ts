import type { ZodError } from "zod";

/**
 * Erreurs indexées par chemin de champ (ex. `participants.0.email`) ;
 * la clé `_global` porte les erreurs générales.
 */
export type Erreurs = Record<string, string[]>;

export type Resultat<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; erreurs: Erreurs };

export function echec(message: string): { ok: false; erreurs: Erreurs } {
  return { ok: false, erreurs: { _global: [message] } };
}

export function erreursZod(zodError: ZodError): Erreurs {
  const erreurs: Erreurs = {};
  for (const probleme of zodError.issues) {
    const cle = probleme.path.map(String).join(".") || "_global";
    (erreurs[cle] ??= []).push(probleme.message);
  }
  return erreurs;
}
