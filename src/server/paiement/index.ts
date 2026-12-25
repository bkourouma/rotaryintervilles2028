import { choisirPrestataire, lireConfigCinetPay } from "./configuration";
import { creerPrestataireCinetPay } from "./prestataires/cinetpay";
import { prestataireDeclare } from "./prestataires/declare";
import { prestataireSimulation } from "./prestataires/simulation";
import type { PaymentProvider } from "./types";

/** CinetPay si sa configuration est complète, quel que soit PAYMENT_PROVIDER. */
export function obtenirCinetPay(): PaymentProvider | null {
  const { config } = lireConfigCinetPay();
  return config ? creerPrestataireCinetPay(config) : null;
}

export function obtenirPrestataire(): PaymentProvider {
  switch (choisirPrestataire()) {
    case "CINETPAY":
      return obtenirCinetPay() ?? prestataireDeclare;
    case "SIMULATION":
      return prestataireSimulation;
    case "DECLARE":
      return prestataireDeclare;
  }
}
