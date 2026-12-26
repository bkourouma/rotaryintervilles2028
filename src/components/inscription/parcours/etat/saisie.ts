// Types de la saisie (chaînes de formulaire) et lectures simples.
import {
  formuleAutorisee,
  PARTICIPANTS_MAX_GROUPE,
  PARTICIPANTS_MIN_GROUPE,
} from "@/server/validation/inscription";
import {
  CODES_FORMULE,
  type CodeFormule,
  type Hebergement,
  type JourArrivee,
  type ModeTransport,
  type Qualite,
  type TailleTshirt,
  type TypeDossier,
} from "@/server/validation/constantes";

export type Etape = 1 | 2 | 3 | 4 | 5 | 6;

export const CHAMPS_IDENTITE = ["nom", "prenoms", "email", "telephone"] as const;
export type ChampIdentite = (typeof CHAMPS_IDENTITE)[number];
export type Identite = Record<ChampIdentite, string> & {
  /** Accord facultatif aux messages d’information : propre à la personne, « non » par défaut. */
  accordInformation: boolean;
};

/** Champs du séjour recopiés à tout le groupe (ni taille, ni restrictions). */
export const CHAMPS_SEJOUR_PARTAGES = [
  "jourArrivee",
  "modeTransport",
  "hebergement",
  "besoinNavette",
  "sortieAgroforesterie",
  "apresMidiBogats",
] as const;

export interface ParticipantSaisie extends Identite {
  /** Clé client stable (liste React) ; jamais envoyée au serveur. */
  cle: string;
  qualite: Qualite | "";
  club: string;
  fonctionClub: string;
  formule: CodeFormule | "";
  tailleTshirt: TailleTshirt | "";
  restrictionsAlimentaires: string;
  jourArrivee: JourArrivee | "";
  modeTransport: ModeTransport | "";
  hebergement: Hebergement | "";
  besoinNavette: boolean;
  sortieAgroforesterie: boolean;
  apresMidiBogats: boolean;
}

export interface Saisie {
  type: TypeDossier | "";
  payeur: Identite;
  payeurParticipe: boolean;
  /** Au moins un. En mode seul, les suivants sont gardés mais ignorés. */
  participants: ParticipantSaisie[];
  consentement: boolean;
  /** Numéro de la prochaine clé client. */
  prochaineCle: number;
}

export function identiteVide(): Identite {
  return { nom: "", prenoms: "", email: "", telephone: "", accordInformation: false };
}

export function participantVierge(numero: number, club = ""): ParticipantSaisie {
  return {
    cle: `p${numero}`,
    ...identiteVide(),
    qualite: "",
    club,
    fonctionClub: "",
    formule: "",
    tailleTshirt: "",
    restrictionsAlimentaires: "",
    jourArrivee: "",
    modeTransport: "",
    hebergement: "",
    besoinNavette: false,
    sortieAgroforesterie: false,
    apresMidiBogats: false,
  };
}

export function saisieInitiale(): Saisie {
  return {
    type: "",
    payeur: identiteVide(),
    payeurParticipe: true,
    participants: [participantVierge(1)],
    consentement: false,
    prochaineCle: 2,
  };
}

/** Formules à proposer : ROTARACT seulement à un Rotaractien. */
export function formulesProposees(qualite: Qualite | ""): CodeFormule[] {
  return CODES_FORMULE.filter((code) =>
    qualite === "" ? code !== "ROTARACT" : formuleAutorisee(qualite, code),
  );
}

export function participantEstPayeur(saisie: Saisie, cle: string): boolean {
  return (
    saisie.type === "GROUPE" &&
    saisie.payeurParticipe &&
    saisie.participants[0]?.cle === cle
  );
}

/** Les personnes réellement inscrites, identité du payeur résolue. */
export function participantsInscrits(saisie: Saisie): ParticipantSaisie[] {
  if (saisie.type !== "GROUPE") return saisie.participants.slice(0, 1);
  return saisie.participants.map((p, i) =>
    i === 0 && saisie.payeurParticipe ? { ...p, ...saisie.payeur } : p,
  );
}

export function peutAjouter(saisie: Saisie): boolean {
  return saisie.type === "GROUPE" && saisie.participants.length < PARTICIPANTS_MAX_GROUPE;
}

/** Faux sous 2 personnes, et pour le payeur participant (décocher « Je participe aussi »). */
export function peutRetirer(saisie: Saisie, cle: string): boolean {
  return (
    saisie.type === "GROUPE" &&
    saisie.participants.length > PARTICIPANTS_MIN_GROUPE &&
    saisie.participants.some((p) => p.cle === cle) &&
    !participantEstPayeur(saisie, cle)
  );
}
