// Règle unique des montants acceptés en ligne, partagée par le démarrage et le suivi.
import type { Prestataire } from "@/server/validation/constantes";

import { MONTANT_MAX_FCFA, MONTANT_MIN_FCFA } from "./prestataires/cinetpay";
import { MONTANT_MIN_PAYSECUREHUB_FCFA } from "./prestataires/paysecurehub";

/** Montants que le prestataire encaisse en ligne ; `null` : aucune limite connue. */
export function bornesEnLigne(
  prestataire: Prestataire,
): { minFcfa: number; maxFcfa: number | null } | null {
  switch (prestataire) {
    case "CINETPAY":
      return { minFcfa: MONTANT_MIN_FCFA, maxFcfa: MONTANT_MAX_FCFA };
    case "PAYSECUREHUB":
      // Aucun plafond n'est documenté : les limites des moyens de paiement
      // s'appliquent sur la page du prestataire.
      return { minFcfa: MONTANT_MIN_PAYSECUREHUB_FCFA, maxFcfa: null };
    default:
      return null;
  }
}

/** `true` si le paiement en ligne actif ne peut pas encaisser ce montant. */
export function refuseEnLigne(
  prestataire: Prestataire,
  montantFcfa: number,
): boolean {
  const bornes = bornesEnLigne(prestataire);
  if (!bornes) return false;
  return (
    montantFcfa < bornes.minFcfa ||
    (bornes.maxFcfa !== null && montantFcfa > bornes.maxFcfa)
  );
}
