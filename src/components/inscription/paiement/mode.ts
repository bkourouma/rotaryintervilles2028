// Ce que chaque mode de paiement permet, et les textes qui en dépendent : ni React ni DOM.
import { MOYENS_PAIEMENT } from "@/content/formules";
import { coordonneesReglement, type CoordonneeReglement } from "@/content/reglement";
import type { Prestataire } from "@/server/validation/constantes";

import type { Genre } from "./logique";

/** Seule information transmise au navigateur : jamais le nom du prestataire. */
export type ModePaiement = "en-ligne" | "declare";

/** La simulation joue le rôle d’un paiement en ligne. */
export function modePaiement(prestataire: Prestataire): ModePaiement {
  return prestataire === "DECLARE" ? "declare" : "en-ligne";
}

/** Pourquoi le paiement en ligne n’est pas proposé quand il refuse le montant. */
export const MOTIF_VIREMENT =
  "Ce montant se règle par virement bancaire\u00A0: le paiement en ligne ne l’accepte pas.";

/** Un montant que le paiement en ligne refuse se règle comme un versement déclaré. */
export function modeSelonMontant(mode: ModePaiement, virementRequis?: boolean): ModePaiement {
  return virementRequis ? "declare" : mode;
}

/** Ce que le visiteur peut faire : payer ici, envoyer aux coordonnées, ou attendre celles-ci. */
export type Reglement = "en-ligne" | "coordonnees" | "a-venir";

export function reglementPossible(
  mode: ModePaiement,
  coordonnees: readonly CoordonneeReglement[] = coordonneesReglement,
): Reglement {
  if (mode === "en-ligne") return "en-ligne";
  return coordonnees.length > 0 ? "coordonnees" : "a-venir";
}

export interface AffichagePaiement {
  /** Libellé du montant : « à régler » seulement si l’on peut régler. */
  montant: string;
  consigne: string | null;
  /** Moyens du paiement en ligne ; `null` : ni moyens ni bouton de paiement. */
  moyensEnLigne: string | null;
  coordonnees: readonly CoordonneeReglement[];
  /** Phrase qui précède « J’ai déjà payé » ; `null` : pas de déclaration. */
  declaration: string | null;
}

export function affichagePaiement(
  mode: ModePaiement,
  genre: Genre,
  coordonnees: readonly CoordonneeReglement[] = coordonneesReglement,
): AffichagePaiement {
  const club = genre === "club";
  const aRegler = club ? "Cotisation à régler" : "Montant à régler";
  switch (reglementPossible(mode, coordonnees)) {
    case "en-ligne":
      return {
        montant: aRegler,
        consigne: null,
        moyensEnLigne: `Moyens acceptés : ${MOYENS_PAIEMENT}.`,
        coordonnees: [],
        declaration: null,
      };
    case "coordonnees":
      return {
        montant: aRegler,
        consigne:
          coordonnees.length > 1
            ? "Envoyez ce montant à l’un de ces comptes, en rappelant votre référence."
            : "Envoyez ce montant à ce compte, en rappelant votre référence.",
        moyensEnLigne: null,
        coordonnees,
        declaration:
          "Versement envoyé, par virement ou autrement ? Faites votre déclaration : le comité la vérifiera.",
      };
    case "a-venir":
      return {
        montant: club ? "Cotisation du club" : "Montant de l’inscription",
        consigne:
          "Le comité vous communiquera les coordonnées de règlement. Conservez votre référence.",
        moyensEnLigne: null,
        coordonnees: [],
        declaration:
          "Vous avez déjà versé ce montant, par virement par exemple ? Faites votre déclaration : le comité la vérifiera.",
      };
  }
}

export const RIEN_A_REGLER = "Vous n’avez rien à régler pour l’instant.";

/** Sous le titre de l’écran qui suit l’enregistrement (étape 6, club). */
export function resteApresEnregistrement(reglement: Reglement, genre: Genre): string {
  if (reglement === "a-venir") return RIEN_A_REGLER;
  return genre === "club"
    ? "Il reste à régler la cotisation."
    : "Il reste à payer pour terminer votre inscription.";
}

/** Avant l’enregistrement (étape 5) : ce qui vient ensuite. */
export function annonceEnregistrement(reglement: Reglement): string {
  const formule = "Ensuite, seule la formule pourra encore changer, avant le paiement.";
  switch (reglement) {
    case "en-ligne":
      return `L’enregistrement vous donne une référence, puis vient le paiement. ${formule}`;
    case "coordonnees":
      return `L’enregistrement vous donne une référence et les coordonnées de règlement. ${formule}`;
    case "a-venir":
      return `L’enregistrement vous donne une référence. Le comité vous communiquera les coordonnées de règlement. ${formule}`;
  }
}
