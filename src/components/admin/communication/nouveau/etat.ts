// État du parcours, rendu par l’action serveur au formulaire. Module pur.
import type { ApercuAudience } from "@/server/communication/audiences/apercus";
import type { RenduMessage } from "@/server/communication/modeles/rendu";
import type { Erreurs } from "@/server/types";

import type { EtatFormulaire } from "../../etatFormulaire";
import type { Saisie } from "./saisie";

export type Etape = 1 | 2 | 3 | 4;

export interface EtatParcours {
  etape: Etape;
  saisie: Saisie;
  /** Une réponse du serveur, un tour : le formulaire repart de `saisie`. */
  tour: number;
  /** Brouillon repris ou déjà enregistré. */
  campagneId?: string;
  erreurs?: Erreurs;
  /** Brouillon enregistré en information : « pratique » n’est plus proposé. */
  informationSeule?: boolean;
  /** Ce que le serveur a changé ou refusé de faire, et pourquoi. */
  note?: string;
  audience?: ApercuAudience;
  /** Choix (canal, catégorie, cible) dont `audience` est l’aperçu. */
  apercuDe?: string;
  apercu?: { destinataire: { cle: string; nomAffiche: string }; rendu: RenduMessage };
  /** Où poser le focus à l’arrivée ; par défaut, le titre de l’étape. Une note passe avant. */
  focus?: "erreur" | "apercu" | "corps";
}

/** Ancres du parcours, uniques dans la page. */
export const ANCRES = {
  etape: "etape",
  erreur: "etape-refus",
  apercu: "etape-apercu",
  note: "etape-note",
  corps: "etape-texte",
} as const;

/** Résultat annoncé en tête de page. */
export const ANCRE_ANNONCE = "annonce";

/** Formulaire de l’étape 4 qui rouvre une étape ; ses boutons sont dans la vérification. */
export const FORMULAIRE_MODIFIER = "modifier-brouillon";

export interface EtatEssai extends EtatFormulaire {
  /** WhatsApp par lien : l’essai à ouvrir soi-même. */
  lien?: string;
}
