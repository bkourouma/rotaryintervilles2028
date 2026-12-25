import type { Erreurs } from "@/server/types";

import type { Action, Saisie } from "./etat";

/** Ce que reçoit chaque étape de saisie. */
export interface PropsEtape {
  saisie: Saisie;
  erreurs: Erreurs;
  /** Applique des actions et efface l’erreur des champs touchés. */
  modifier: (actions: Action | Action[], clesTouchees?: string[]) => void;
  /** Ajout, retrait, changement de place : les rangs bougent, les erreurs tombent. */
  reorganiser: (actions: Action | Action[], annonce: string) => void;
  /** Fiche dépliée, en groupe. */
  ouverte: string | null;
  /** Déplie et y amène le focus ; `null` replie et laisse le focus sur la fiche repliée. */
  ouvrir: (cle: string | null) => void;
  /** Déplie sans déplacer ni le regard ni le focus. */
  deplier: (cle: string | null) => void;
  annoncer: (message: string) => void;
}
