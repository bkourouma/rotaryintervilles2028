import type { Prestataire } from "@/server/validation/constantes";

export const DEVISE = "XOF";

export interface DemandePaiement {
  transactionId: string;
  /** Référence du dossier ou du club. */
  reference: string;
  montantFcfa: number;
  email: string;
  nom: string;
  prenoms: string;
  /** Sert à préremplir la page de paiement, quand le prestataire le permet. */
  telephone?: string;
}

export interface PaiementOuvert {
  /** Adresse où envoyer le payeur, telle qu'enregistrée dans `Paiement.urlPaiement`. */
  urlPaiement: string;
  referencePrestataire: string | null;
  /** Empreinte du secret de notification ; ne sort jamais du serveur. */
  empreinteJeton?: string;
}

/** État d'une transaction, lu auprès du prestataire et jamais auprès du payeur. */
export type EtatTransaction =
  | {
      etat: "REUSSIE";
      /** `null` si le prestataire ne communique pas le montant encaissé. */
      montantFcfa: number | null;
      devise: string | null;
      referencePrestataire: string | null;
    }
  | { etat: "EN_COURS" }
  | { etat: "ECHOUEE" }
  | { etat: "EXPIREE" };

/** Contrat commun : ajouter un prestataire revient à écrire un objet de ce type. */
export interface PaymentProvider {
  readonly prestataire: Prestataire;
  /** `false` : rien à ouvrir en ligne, le payeur déclare son paiement. */
  readonly enLigne: boolean;
  /**
   * Durée de vie d'un lien de paiement, pour un prestataire qui n'annonce pas son
   * expiration : au-delà, un paiement resté en cours est tenu pour expiré.
   */
  readonly validiteLienMs?: number;
  /** Identifiant unique, accepté par le prestataire et non devinable. */
  genererTransactionId(): string;
  /** Lève `PrestataireIndisponibleError` si le paiement n'a pas pu être ouvert. */
  ouvrir(demande: DemandePaiement): Promise<PaiementOuvert>;
  /** Lève `PrestataireIndisponibleError` si l'état n'a pas pu être lu. */
  consulter(transactionId: string): Promise<EtatTransaction>;
}

export class PrestataireIndisponibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrestataireIndisponibleError";
  }
}
