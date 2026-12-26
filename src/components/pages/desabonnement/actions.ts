"use server";

import { seDesabonner } from "@/server/communication/actions/desabonnement";

import type { EtatDesabonnement } from "./etat";

/** Envoi du bouton de confirmation (POST), avec ou sans JavaScript. */
export async function confirmerDesabonnement(
  precedent: EtatDesabonnement,
  donnees: FormData,
): Promise<EtatDesabonnement> {
  const resultat = await seDesabonner(donnees.get("jeton"));
  const essai = precedent.essai + 1;
  return resultat.ok
    ? { statut: "confirme", message: resultat.message, essai }
    : { statut: "erreur", message: Object.values(resultat.erreurs).flat().join(" "), essai };
}
