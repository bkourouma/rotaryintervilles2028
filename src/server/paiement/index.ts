import type { Prestataire } from "@/server/validation/constantes";

import {
  choisirPrestataire,
  lireConfigCinetPay,
  lireConfigPaySecureHub,
} from "./configuration";
import { creerPrestataireCinetPay } from "./prestataires/cinetpay";
import { prestataireDeclare } from "./prestataires/declare";
import { creerPrestatairePaySecureHub } from "./prestataires/paysecurehub";
import { prestataireSimulation } from "./prestataires/simulation";
import type { PaymentProvider } from "./types";

/** CinetPay si sa configuration est complète, quel que soit PAYMENT_PROVIDER. */
export function obtenirCinetPay(): PaymentProvider | null {
  const { config } = lireConfigCinetPay();
  return config ? creerPrestataireCinetPay(config) : null;
}

/** PaySecureHub si sa configuration est complète, quel que soit PAYMENT_PROVIDER. */
export function obtenirPaySecureHub(): PaymentProvider | null {
  const { config } = lireConfigPaySecureHub();
  return config ? creerPrestatairePaySecureHub(config) : null;
}

/** Prestataires qui encaissent réellement en ligne, et dont l'état se relit. */
export function encaisseEnLigne(prestataire: Prestataire): boolean {
  return prestataire === "CINETPAY" || prestataire === "PAYSECUREHUB";
}

/**
 * Le prestataire qui a ouvert un paiement, pour en relire l'état même si un autre
 * est actif aujourd'hui. `null` : il n'encaisse pas en ligne, ou n'est plus configuré.
 */
export function obtenirEnLigne(
  prestataire: Prestataire,
): PaymentProvider | null {
  switch (prestataire) {
    case "CINETPAY":
      return obtenirCinetPay();
    case "PAYSECUREHUB":
      return obtenirPaySecureHub();
    default:
      return null;
  }
}

export function obtenirPrestataire(): PaymentProvider {
  const actif = choisirPrestataire();
  switch (actif) {
    case "CINETPAY":
    case "PAYSECUREHUB":
      return obtenirEnLigne(actif) ?? prestataireDeclare;
    case "SIMULATION":
      return prestataireSimulation;
    case "DECLARE":
      return prestataireDeclare;
  }
}
