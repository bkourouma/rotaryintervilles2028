import { choisirPrestataire } from "@/server/paiement/configuration";
import { refuseEnLigne } from "@/server/paiement/plafond";

/** Champ absent quand le paiement en ligne n'oppose rien. */
export function indicationVirement(montantFcfa: number): { virementRequis?: true } {
  return refuseEnLigne(choisirPrestataire(), montantFcfa) ? { virementRequis: true } : {};
}
