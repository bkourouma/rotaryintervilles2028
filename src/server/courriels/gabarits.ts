import { formatFCFA } from "@/lib/format";

import type { Courriel } from "./mailer";

export interface DonneesCourriel {
  reference: string;
  email: string;
  prenoms: string;
  nom: string;
  montantFcfa: number;
}

const SIGNATURE = "Le comité d'organisation";

export function gabaritConfirmationInscription(d: DonneesCourriel): Courriel {
  return {
    type: "confirmation-inscription",
    a: d.email,
    sujet: `Inscription enregistrée : ${d.reference}`,
    texte: [
      `Bonjour ${d.prenoms} ${d.nom},`,
      "",
      "Votre inscription est bien enregistrée.",
      `Référence : ${d.reference}`,
      `Montant à régler : ${formatFCFA(d.montantFcfa)}`,
      "",
      "Elle sera définitive après confirmation du paiement. Conservez votre référence : elle vous sera demandée avec cette adresse e-mail.",
      "",
      SIGNATURE,
    ].join("\n"),
  };
}

export function gabaritConfirmationPaiement(d: DonneesCourriel): Courriel {
  return {
    type: "confirmation-paiement",
    a: d.email,
    sujet: `Paiement confirmé : ${d.reference}`,
    texte: [
      `Bonjour ${d.prenoms} ${d.nom},`,
      "",
      `Nous confirmons la réception de votre paiement de ${formatFCFA(d.montantFcfa)}.`,
      `Référence : ${d.reference}`,
      "",
      "Merci et à bientôt à Daloa.",
      "",
      SIGNATURE,
    ].join("\n"),
  };
}
