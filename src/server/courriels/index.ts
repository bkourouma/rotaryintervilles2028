import {
  gabaritConfirmationInscription,
  gabaritConfirmationPaiement,
  type DonneesCourriel,
} from "./gabarits";
import { obtenirMailer, type Courriel, type TypeCourriel } from "./mailer";

export { definirMailer, mailerConsole, obtenirMailer } from "./mailer";
export type { Courriel, Mailer, TypeCourriel } from "./mailer";
export type { DonneesCourriel } from "./gabarits";

// Un échec d'envoi ne doit jamais interrompre une inscription ou un paiement.
async function envoyerSansLever(
  type: TypeCourriel,
  reference: string,
  construire: () => Courriel,
): Promise<void> {
  try {
    await obtenirMailer().envoyer(construire());
  } catch (erreur) {
    if (process.env.NODE_ENV === "production") {
      // Le message d'un transport peut citer l'adresse : seule sa classe est gardée.
      const classe = erreur instanceof Error ? erreur.constructor.name : typeof erreur;
      console.error(`Échec d'envoi du courriel (${type}) : ${classe}.`);
    } else {
      console.error(`Échec d'envoi du courriel pour ${reference} :`, erreur);
    }
  }
}

export function envoyerConfirmationInscription(donnees: DonneesCourriel): Promise<void> {
  return envoyerSansLever("confirmation-inscription", donnees.reference, () =>
    gabaritConfirmationInscription(donnees),
  );
}

export function envoyerConfirmationPaiement(donnees: DonneesCourriel): Promise<void> {
  return envoyerSansLever("confirmation-paiement", donnees.reference, () =>
    gabaritConfirmationPaiement(donnees),
  );
}
