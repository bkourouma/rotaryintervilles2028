// État d’un formulaire du comité, partagé entre l’action serveur et le composant client.
import type { Erreurs } from "@/server/types";

export interface EtatFormulaire {
  erreurs?: Erreurs;
  /** Saisies à rendre au formulaire après une erreur. Jamais un mot de passe. */
  valeurs?: Record<string, string>;
  /** Les mêmes saisies avec toutes leurs valeurs (cases à cocher, listes multiples). */
  listes?: Record<string, string[]>;
}

export type ActionFormulaire = (
  etat: EtatFormulaire,
  formulaire: FormData,
) => Promise<EtatFormulaire>;

export const ETAT_INITIAL: EtatFormulaire = {};

/** Champ caché qui porte la page où revenir ; ajouté par `FormulaireAction`. */
export const CHAMP_RETOUR = "retour";

/** Messages sans champ visible pour les porter : ils vont dans le bandeau. */
export function erreursHorsChamps(etat: EtatFormulaire, champs: readonly string[]): string[] {
  return Object.entries(etat.erreurs ?? {}).flatMap(([cle, messages]) =>
    champs.includes(cle) ? [] : messages,
  );
}
