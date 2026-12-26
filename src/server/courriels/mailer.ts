import { lireConfigurationSmtp, creerMailerSmtp } from "./smtp";

export type TypeCourriel =
  | "confirmation-inscription"
  | "confirmation-paiement"
  | "rappel-activite-attribuee"
  | "rappel-echeance-sept-jours"
  | "rappel-echeance-demain"
  | "rappel-recapitulatif-retards"
  | "campagne";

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
 * Transport de repli, tant que le SMTP n'est pas configuré : écrit le message dans la
 * console, rien n'est envoyé.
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

// Sans appel à `definirMailer`, le transport est SMTP dès que SMTP_HOST et SMTP_FROM
// sont renseignés (voir `smtp.ts`), la console sinon.
let mailerImpose: Mailer | null = null;
let smtp: { cle: string; mailer: Mailer } | null = null;

export function obtenirMailer(): Mailer {
  if (mailerImpose) return mailerImpose;
  const configuration = lireConfigurationSmtp(process.env);
  if (!configuration) return mailerConsole;
  const cle = JSON.stringify(configuration);
  if (smtp?.cle !== cle) smtp = { cle, mailer: creerMailerSmtp(configuration) };
  return smtp.mailer;
}

/** Impose un transport (tests). */
export function definirMailer(mailer: Mailer): void {
  mailerImpose = mailer;
}
