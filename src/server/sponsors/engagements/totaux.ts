// Totaux d'un échéancier. Calculs purs, en FCFA entiers : seule définition de
// « encaissé », « en attente » et « reste ».

export interface VersementCompte {
  montantRecuFcfa: number | null;
  valideParId: string | null;
  annuleLe: Date | null;
}

export interface TotauxSponsoring {
  promisFcfa: number;
  /** Réceptions validées et non annulées. */
  encaisseFcfa: number;
  /** Réceptions saisies, pas encore validées. */
  enAttenteFcfa: number;
  /** `promis − encaissé` ; négatif si l'entreprise a versé davantage. */
  resteFcfa: number;
}

export type EtatVersement = "ATTENDU" | "A_VALIDER" | "VALIDE" | "ANNULE";

export function etatVersement(versement: VersementCompte): EtatVersement {
  if (versement.annuleLe !== null) return "ANNULE";
  if (versement.valideParId !== null) return "VALIDE";
  return versement.montantRecuFcfa === null ? "ATTENDU" : "A_VALIDER";
}

export function totaliser(
  promisFcfa: number,
  versements: readonly VersementCompte[],
): TotauxSponsoring {
  const somme = (etat: EtatVersement) =>
    versements
      .filter((v) => etatVersement(v) === etat)
      .reduce((total, v) => total + (v.montantRecuFcfa ?? 0), 0);
  const encaisseFcfa = somme("VALIDE");
  return {
    promisFcfa,
    encaisseFcfa,
    enAttenteFcfa: somme("A_VALIDER"),
    resteFcfa: promisFcfa - encaisseFcfa,
  };
}
