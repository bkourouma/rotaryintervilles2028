export interface EtatDesabonnement {
  statut: "initial" | "confirme" | "erreur";
  /** Réponse du serveur : la confirmation, ou le motif de l’échec. */
  message: string;
  /** Nombre d’envois, pour annoncer de nouveau une erreur répétée. */
  essai: number;
}

export const ETAT_INITIAL: EtatDesabonnement = { statut: "initial", message: "", essai: 0 };
