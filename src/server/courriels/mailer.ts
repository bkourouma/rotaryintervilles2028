export type TypeCourriel = "confirmation-inscription" | "confirmation-paiement";

export interface Courriel {
  /** Seule information sur le message écrite au journal en production. */
  type?: TypeCourriel;
  a: string;
  sujet: string;
  texte: string;
}

export interface Mailer {
  envoyer(c: Courriel): Promise<void>;
}

/**
 * Transport par défaut : écrit le message dans la console, rien n'est envoyé.
 * En production, une seule ligne sans donnée personnelle.
 */
export const mailerConsole: Mailer = {
  async envoyer({ type, a, sujet, texte }) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        `[courriel non envoyé] Type : ${type ?? "non précisé"}. L'envoi réel n'est pas branché.`,
      );
      return;
    }
    console.info(`[courriel non envoyé]\nÀ : ${a}\nSujet : ${sujet}\n\n${texte}`);
  },
};

// Brancher un SMTP réel (non activé, aucune dépendance SMTP installée) :
// 1. ajouter une bibliothèque d'envoi et des variables d'environnement SMTP_* ;
// 2. écrire un `Mailer` dont `envoyer` transmet `a`, `sujet` et `texte` ;
// 3. l'installer ici à la place de `mailerConsole`, ou via `definirMailer`
//    au démarrage du serveur.
let mailerCourant: Mailer = mailerConsole;

export function obtenirMailer(): Mailer {
  return mailerCourant;
}

/** Remplace le transport (tests, futur SMTP). */
export function definirMailer(mailer: Mailer): void {
  mailerCourant = mailer;
}
