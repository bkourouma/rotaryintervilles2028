// Contrat d'un prestataire d'envoi WhatsApp automatique.

/** Message fondé sur un modèle approuvé : le seul qu'on puisse envoyer sans échange préalable. */
export interface MessageModeleWhatsApp {
  /** Numéro E.164 (`+…`). */
  destinataire: string;
  /** Nom et langue du modèle approuvé, ex. « rappel_paiement » et « fr ». */
  modele: string;
  langue: string;
  /** Valeurs des variables du corps, dans l'ordre. */
  parametres: string[];
}

export interface WhatsAppProvider {
  /**
   * Renvoie l'identifiant du message, repris par le webhook (`identifiantExterne`). Tout
   * échec lève `ErreurWhatsApp`.
   */
  envoyerModele(message: MessageModeleWhatsApp): Promise<{ identifiant: string }>;
}

/** TEMPORAIRE : à retenter plus tard. DEFINITIVE : retenter ne servirait à rien. */
export type NatureErreurWhatsApp = "TEMPORAIRE" | "DEFINITIVE";

/**
 * Jamais de donnée personnelle, ni de réponse brute du prestataire : `code` est un code
 * d'erreur ou un statut HTTP.
 */
export class ErreurWhatsApp extends Error {
  constructor(
    readonly nature: NatureErreurWhatsApp,
    readonly code: string,
  ) {
    super(`Envoi WhatsApp en échec (${nature}, ${code}).`);
    this.name = "ErreurWhatsApp";
  }
}
