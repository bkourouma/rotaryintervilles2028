// Report de l'état lu chez le prestataire, et traitement de ses notifications.
import { db } from "@/server/db";
import type { StatutPaiement } from "@/server/validation/constantes";

import { obtenirCinetPay } from ".";
import { lireConfigCinetPay } from "./configuration";
import { jetonValable, lireNotification } from "./prestataires/cinetpay";
import { enregistrerEchec, enregistrerSucces } from "./transitions";
import type { EtatTransaction } from "./types";

/** Motifs lus par le payeur dans le suivi de son inscription. */
export const MOTIF_ECHEC = {
  REFUSE: "Le paiement n’a pas abouti.",
  EXPIRE: "Le lien de paiement a expiré.",
  INTERROMPU: "L’ouverture du paiement a été interrompue.",
} as const;

/** Trace technique, sans donnée du payeur. */
export function consignerIndisponibilite(reference: string, erreur: unknown): void {
  const detail = erreur instanceof Error ? `${erreur.name}\u00A0: ${erreur.message}` : "inconnue";
  console.error(`[paiement] ${reference} : ${detail}`);
}

/** Une transaction en cours ou expirée ne change rien : l'argent peut encore arriver. */
export async function appliquerEtat(
  paiementId: string,
  acteur: string,
  etat: EtatTransaction,
): Promise<StatutPaiement | null> {
  if (etat.etat === "REUSSIE") {
    const accepter = lireConfigCinetPay().config?.accepterSansMontant ?? false;
    return enregistrerSucces(paiementId, acteur, etat, accepter);
  }
  if (etat.etat === "ECHOUEE") {
    await enregistrerEchec(paiementId, acteur, MOTIF_ECHEC.REFUSE);
  }
  return null;
}

/**
 * Traite une notification CinetPay et renvoie le code HTTP de la réponse. Le
 * corps reçu ne sert qu'à désigner et authentifier la transaction : statut et
 * montant sont relus auprès de CinetPay.
 */
export async function traiterNotification(
  corps: string,
  typeContenu: string | null,
): Promise<200 | 400 | 401 | 503> {
  const notification = lireNotification(corps, typeContenu);
  if (!notification) return 400;

  const paiement = await db.paiement.findUnique({
    where: { transactionId: notification.transactionId, prestataire: "CINETPAY" },
  });
  // Même réponse si la transaction est inconnue ou si le jeton est faux.
  if (!paiement || !jetonValable(notification.jeton, paiement.empreinteJeton)) return 401;

  const cinetpay = obtenirCinetPay();
  if (!cinetpay) {
    console.error("[paiement] Notification reçue, mais CinetPay n'est pas configuré.");
    return 503;
  }

  let etat: EtatTransaction;
  try {
    etat = await cinetpay.consulter(paiement.transactionId);
  } catch (erreur) {
    consignerIndisponibilite(paiement.transactionId, erreur);
    return 503;
  }
  await appliquerEtat(paiement.id, "CINETPAY", etat);
  return 200;
}
