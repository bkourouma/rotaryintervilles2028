import { genererTransactionId } from "@/server/reference";

import { PrestataireIndisponibleError, type PaymentProvider } from "../types";

/** Le payeur règle de son côté et déclare sa référence ; le comité vérifie. */
export const prestataireDeclare: PaymentProvider = {
  prestataire: "DECLARE",
  enLigne: false,
  genererTransactionId,
  async ouvrir() {
    throw new PrestataireIndisponibleError("Aucun paiement en ligne en mode déclaré.");
  },
  async consulter() {
    return { etat: "EN_COURS" };
  },
};
