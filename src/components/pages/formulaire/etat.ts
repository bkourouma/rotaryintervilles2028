import type { Erreurs } from "@/server/types";

/** État d’un formulaire public entre deux envois. */
export interface EtatFormulaire {
  statut: "initial" | "erreur" | "succes";
  erreurs: Erreurs;
  /** Valeurs saisies, redonnées en `defaultValue` après une erreur. */
  valeurs: Record<string, string>;
  /** Numéro de l’envoi : remonte les champs et redéclenche l’annonce. */
  essai: number;
}

export const ETAT_INITIAL: EtatFormulaire = {
  statut: "initial",
  erreurs: {},
  valeurs: {},
  essai: 0,
};
