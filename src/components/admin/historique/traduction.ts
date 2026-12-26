// Journal d'audit en français. Module pur. Le prestataire de paiement n'est jamais nommé.
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_MOYEN_PAIEMENT,
  LIBELLES_STATUT_PAIEMENT,
} from "@/server/validation/constantes";

import { neutraliser } from "../format";

export const ACTIONS_JOURNAL: Readonly<Record<string, string>> = {
  PAIEMENT_INITIE: "Paiement en ligne commencé",
  PAIEMENT_DECLARE: "Paiement déclaré",
  PAIEMENT_CONFIRME: "Paiement confirmé",
  PAIEMENT_ECHOUE: "Paiement non abouti",
  PAIEMENT_MONTANT_RECU: "Montant reçu communiqué",
  PAIEMENT_ENCAISSE_A_VERIFIER: "Somme encaissée, à vérifier",
  PAIEMENT_VALIDE: "Paiement validé",
  PAIEMENT_REFUSE: "Paiement refusé",
  PAIEMENT_REVERIFIE: "Paiement revérifié",
  INSCRIPTION_ANNULEE: "Inscription annulée",
  CHANGEMENT_FORMULE: "Formule changée",
};

export function libelleAction(code: string): string {
  if (Object.hasOwn(ACTIONS_JOURNAL, code)) return ACTIONS_JOURNAL[code];
  const mots = code.replace(/[._]+/g, " ").trim().toLowerCase();
  return mots ? mots.charAt(0).toUpperCase() + mots.slice(1) : "Action non précisée";
}

const PRESTATAIRES = ["CINETPAY", "PAYSECUREHUB", "SIMULATION", "DECLARE"];

export function nomActeur({
  acteur,
  acteurNom,
}: {
  acteur: string;
  acteurNom: string | null;
}): string {
  if (acteurNom) return acteurNom;
  if (acteur === "payeur") return "Payeur";
  return PRESTATAIRES.includes(acteur) ? "Prestataire" : "Système";
}

export interface Reperes {
  /** Identifiant d'un paiement → numéro affiché sur la fiche. */
  paiements: ReadonlyMap<string, number>;
  /** Identifiant d'un participant → nom affiché. */
  participants?: ReadonlyMap<string, string>;
}

const ETATS_LUS: Record<string, string> = {
  REUSSIE: "réussi",
  EN_COURS: "en cours",
  ECHOUEE: "non abouti",
  EXPIREE: "expiré",
};

function remplacerCodes(texte: string, libelles: Readonly<Record<string, string>>): string {
  return texte.replace(/\b[A-Z][A-Z_]+\b/g, (code) =>
    Object.hasOwn(libelles, code) ? libelles[code] : code,
  );
}

const enMinuscules = (libelles: Record<string, string>) =>
  Object.fromEntries(Object.entries(libelles).map(([code, l]) => [code, l.toLowerCase()]));

/**
 * Détail d'une ligne, lisible par le comité. Les codes ne sont traduits que dans les lignes
 * écrites par le moteur : un motif saisi à la main reste tel quel.
 */
export function detailLisible(
  action: string,
  details: string | null,
  reperes: Reperes,
): string | null {
  if (!details) return null;
  let texte = details
    .replace(/\bpaiement ([A-Za-z0-9_-]{8,})/g, (tout, id: string) => {
      const numero = reperes.paiements.get(id);
      return numero ? `paiement ${numero}` : tout;
    })
    .replace(/\bparticipant ([A-Za-z0-9_-]{8,})/g, (tout, id: string) => {
      const nom = reperes.participants?.get(id);
      return nom ? `participant ${nom}` : tout;
    })
    .replace(/ \((CINETPAY|PAYSECUREHUB|SIMULATION|DECLARE)\)/g, (_, code: string) =>
      code === "SIMULATION" ? " (essai)" : code === "DECLARE" ? "" : " (en ligne)",
    );

  if (action === "PAIEMENT_DECLARE") texte = remplacerCodes(texte, LIBELLES_MOYEN_PAIEMENT);
  if (action === "CHANGEMENT_FORMULE") {
    texte = remplacerCodes(texte, LIBELLES_CODE_FORMULE).replace(/ -> /g, " → ");
  }
  if (action === "PAIEMENT_REVERIFIE") {
    texte = remplacerCodes(texte, { ...ETATS_LUS, ...enMinuscules(LIBELLES_STATUT_PAIEMENT) });
  }
  const neutre = neutraliser(texte);
  return neutre.charAt(0).toUpperCase() + neutre.slice(1);
}
