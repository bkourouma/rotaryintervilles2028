import type { Erreurs } from "@/server/types";
import { CHAMP_OBLIGATOIRE } from "@/server/validation/commun";

/** Premier message d’un champ, ou rien. */
export function messageErreur(erreurs: Erreurs, cle: string): string | undefined {
  return erreurs[cle]?.[0];
}

const CONTROLES =
  "input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)";

/**
 * Donne le focus au premier contrôle en erreur, dans l’ordre du document. Un groupe
 * (radiogroup, fieldset) reçoit le focus sur son choix coché, sinon sur son premier contrôle.
 * À appeler après le rendu des erreurs.
 */
export function focaliserPremiereErreur(racine: HTMLElement | null): void {
  if (!racine) return;
  for (const element of racine.querySelectorAll<HTMLElement>('[aria-invalid="true"]')) {
    const cible = element.matches(CONTROLES)
      ? element
      : (element.querySelector<HTMLElement>("input:checked:not(:disabled)") ??
        element.querySelector<HTMLElement>(CONTROLES));
    if (cible) {
      cible.focus();
      return;
    }
  }
}

/** Messages du serveur trop généraux pour un choix en capsules ou en tuiles. */
const GENERIQUES: readonly string[] = [CHAMP_OBLIGATOIRE, "Choisissez une valeur dans la liste."];

/** Pour soi, puis pour une autre personne du groupe. */
const CHOIX = {
  type: ["Choisissez une des deux réponses."],
  qualite: ["Choisissez votre qualité.", "Choisissez sa qualité."],
  formule: ["Choisissez votre formule.", "Choisissez sa formule."],
  jourArrivee: ["Choisissez votre jour d’arrivée.", "Choisissez son jour d’arrivée."],
  modeTransport: ["Choisissez votre transport.", "Choisissez son transport."],
  hebergement: ["Choisissez votre hébergement.", "Choisissez son hébergement."],
  tailleTshirt: ["Choisissez votre taille.", "Choisissez sa taille."],
  moyen: ["Choisissez le moyen utilisé."],
} as const satisfies Record<string, readonly [string, string?]>;

/**
 * Erreur d’un choix, qui nomme ce qu’il faut choisir. Un message précis du serveur (formule
 * réservée, par exemple) passe tel quel. `soi` : la personne répond pour elle-même.
 */
export function messageChoix(
  erreurs: Erreurs,
  cle: string,
  choix: keyof typeof CHOIX,
  soi = true,
): string | undefined {
  const message = messageErreur(erreurs, cle);
  if (!message || !GENERIQUES.includes(message)) return message;
  const [pourSoi, pourAutrui = pourSoi] = CHOIX[choix];
  return soi ? pourSoi : pourAutrui;
}
