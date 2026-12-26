import { genererTransactionId } from "@/server/reference";

import type { PaymentProvider } from "../types";

export const CHEMIN_SIMULATION = "/inscription/paiement/simulation";

/** Paiement fictif : une page interne joue le rôle du prestataire. */
export const prestataireSimulation: PaymentProvider = {
  prestataire: "SIMULATION",
  enLigne: true,
  genererTransactionId,
  async ouvrir({ transactionId }) {
    return {
      urlPaiement: `${CHEMIN_SIMULATION}?ref=${encodeURIComponent(transactionId)}`,
      referencePrestataire: null,
    };
  },
  // La décision vient des actions de simulation, jamais d'une consultation.
  async consulter() {
    return { etat: "EN_COURS" };
  },
};
