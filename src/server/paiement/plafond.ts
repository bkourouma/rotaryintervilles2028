// Règle unique des montants acceptés en ligne, partagée par le démarrage et le suivi.
import type { Prestataire } from "@/server/validation/constantes";

import { MONTANT_MAX_FCFA, MONTANT_MIN_FCFA } from "./prestataires/cinetpay";

/** `true` si le paiement en ligne actif ne peut pas encaisser ce montant. */
export function refuseEnLigne(prestataire: Prestataire, montantFcfa: number): boolean {
  return (
    prestataire === "CINETPAY" &&
    (montantFcfa < MONTANT_MIN_FCFA || montantFcfa > MONTANT_MAX_FCFA)
  );
}
