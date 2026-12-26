// Report de l'état lu chez le prestataire, et traitement de ses notifications.
import { db } from "@/server/db";
import type { Prestataire, StatutPaiement } from "@/server/validation/constantes";

import { obtenirEnLigne } from ".";
import { lireConfigCinetPay } from "./configuration";
import { jetonValable, lireNotification } from "./prestataires/cinetpay";
import { lireNotification as lireNotificationPaySecureHub } from "./prestataires/paysecurehub";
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
    // Seul CinetPay peut taire le montant encaissé ; `acteur` vaut le prestataire
    // ou le membre du comité qui a relancé la lecture.
    const accepter = lireConfigCinetPay().config?.accepterSansMontant ?? false;
    return enregistrerSucces(paiementId, acteur, etat, accepter);
  }
  if (etat.etat === "ECHOUEE") {
    await enregistrerEchec(paiementId, acteur, MOTIF_ECHEC.REFUSE);
  }
  return null;
}

type CodeNotification = 200 | 400 | 401 | 503;

/** Relit l'état chez le prestataire qui a ouvert le paiement, puis le reporte. */
async function relire(paiement: {
  id: string;
  transactionId: string;
  prestataire: Prestataire;
}): Promise<200 | 503> {
  const prestataire = obtenirEnLigne(paiement.prestataire);
  if (!prestataire) {
    console.error("[paiement] Notification reçue, mais le prestataire n'est pas configuré.");
    return 503;
  }
  let etat: EtatTransaction;
  try {
    etat = await prestataire.consulter(paiement.transactionId);
  } catch (erreur) {
    consignerIndisponibilite(paiement.transactionId, erreur);
    return 503;
  }
  await appliquerEtat(paiement.id, paiement.prestataire, etat);
  return 200;
}

/**
 * Traite la notification d'un prestataire et renvoie le code HTTP de la réponse.
 * Le corps reçu ne sert qu'à désigner la transaction (et, pour CinetPay, à
 * l'authentifier) : statut et montant sont relus auprès du prestataire.
 */
export async function traiterNotification(
  corps: string,
  typeContenu: string | null,
): Promise<CodeNotification> {
  const cinetpay = lireNotification(corps, typeContenu);
  if (cinetpay) {
    const paiement = await db.paiement.findUnique({
      where: { transactionId: cinetpay.transactionId, prestataire: "CINETPAY" },
    });
    // Même réponse si la transaction est inconnue ou si le jeton est faux.
    if (!paiement || !jetonValable(cinetpay.jeton, paiement.empreinteJeton)) return 401;
    return relire(paiement);
  }

  const transactionId = lireNotificationPaySecureHub(corps);
  if (!transactionId) return 400;
  const paiement = await db.paiement.findUnique({
    where: { transactionId, prestataire: "PAYSECUREHUB" },
  });
  // Transaction inconnue : rien à relire, et rien à faire répéter au prestataire.
  if (!paiement) return 200;
  return relire(paiement);
}
