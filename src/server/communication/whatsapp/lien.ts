import { estE164 } from "./numero";

/**
 * Lien `https://wa.me/<numéro sans +>?text=<message encodé>`. Il contient un numéro et un
 * message : à produire à la demande, sans jamais l'enregistrer ni le journaliser.
 *
 * Lève une erreur, sans citer le numéro, s'il n'est pas au format E.164.
 */
export function lienWhatsApp(telephoneE164: string, texte: string): string {
  if (!estE164(telephoneE164)) throw new Error("Numéro WhatsApp invalide : E.164 attendu.");
  // `toWellFormed` : un émoji tronqué ferait échouer l'encodage.
  return `https://wa.me/${telephoneE164.slice(1)}?text=${encodeURIComponent(texte.toWellFormed())}`;
}
