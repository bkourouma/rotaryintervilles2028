import type { TypeDossier } from "@/server/validation/constantes";
import {
  formuleAutorisee,
  PARTICIPANTS_MIN_GROUPE,
} from "@/server/validation/inscription";

import {
  CHAMPS_IDENTITE,
  CHAMPS_SEJOUR_PARTAGES,
  identiteVide,
  participantEstPayeur,
  participantVierge,
  peutAjouter,
  peutRetirer,
  saisieInitiale,
  type ChampIdentite,
  type Identite,
  type ParticipantSaisie,
  type Saisie,
} from "./saisie";

export type Action =
  | { type: "choisirType"; valeur: TypeDossier }
  | { type: "modifierPayeur"; champ: ChampIdentite; valeur: string }
  | { type: "definirAccordPayeur"; valeur: boolean }
  | { type: "modifierParticipant"; cle: string; champs: Partial<Omit<ParticipantSaisie, "cle">> }
  | { type: "ajouterParticipant" }
  | { type: "retirerParticipant"; cle: string }
  | { type: "definirPayeurParticipe"; valeur: boolean }
  | { type: "appliquerSejour"; cle: string }
  | { type: "definirConsentement"; valeur: boolean }
  | { type: "remplacer"; saisie: Saisie }
  | { type: "reinitialiser" };

function aUneIdentite(identite: Identite): boolean {
  // Un accord coché compte : il suit sa personne au lieu de passer à une autre.
  return identite.accordInformation || CHAMPS_IDENTITE.some((champ) => identite[champ].trim() !== "");
}

function identiteDe({ nom, prenoms, email, telephone, accordInformation }: Identite): Identite {
  return { nom, prenoms, email, telephone, accordInformation };
}

// La personne seule et le payeur participant sont la même : l'identité suit.
function choisirType(saisie: Saisie, type: TypeDossier): Saisie {
  if (saisie.type === type) return saisie;
  const [premier, ...autres] = saisie.participants;

  if (type === "INDIVIDUELLE") {
    const reprendre =
      saisie.type === "GROUPE" && saisie.payeurParticipe && aUneIdentite(saisie.payeur);
    return {
      ...saisie,
      type,
      participants: reprendre
        ? [{ ...premier, ...saisie.payeur }, ...autres]
        : saisie.participants,
    };
  }

  const transferer = saisie.payeurParticipe && aUneIdentite(premier);
  const participants = transferer
    ? [{ ...premier, ...identiteVide() }, ...autres]
    : [...saisie.participants];
  let { prochaineCle } = saisie;
  while (participants.length < PARTICIPANTS_MIN_GROUPE) {
    participants.push(participantVierge(prochaineCle++, premier.club));
  }
  return {
    ...saisie,
    type,
    payeur: transferer ? identiteDe(premier) : saisie.payeur,
    participants,
    prochaineCle,
  };
}

function modifierParticipant(
  saisie: Saisie,
  cle: string,
  champs: Partial<Omit<ParticipantSaisie, "cle">>,
): Saisie {
  const retenus = { ...champs };
  if (participantEstPayeur(saisie, cle)) {
    for (const champ of CHAMPS_IDENTITE) delete retenus[champ];
    delete retenus.accordInformation;
  }
  return {
    ...saisie,
    participants: saisie.participants.map((p) => {
      if (p.cle !== cle) return p;
      const suivant = { ...p, ...retenus, cle };
      // Qualité ou formule devenue incompatible : la formule est à rechoisir.
      if (
        suivant.formule !== "" &&
        !formuleAutorisee(suivant.qualite || "INVITE", suivant.formule)
      ) {
        suivant.formule = "";
      }
      return suivant;
    }),
  };
}

function definirPayeurParticipe(saisie: Saisie, valeur: boolean): Saisie {
  if (saisie.payeurParticipe === valeur) return saisie;
  const suivant = { ...saisie, payeurParticipe: valeur };
  const premier = saisie.participants[0];
  // Une autre personne occupe la première place : le payeur s'ajoute devant elle.
  if (valeur && aUneIdentite(premier) && peutAjouter(saisie)) {
    return {
      ...suivant,
      participants: [
        participantVierge(saisie.prochaineCle, premier.club),
        ...saisie.participants,
      ],
      prochaineCle: saisie.prochaineCle + 1,
    };
  }
  return suivant;
}

export function reducteur(saisie: Saisie, action: Action): Saisie {
  switch (action.type) {
    case "choisirType":
      return choisirType(saisie, action.valeur);
    case "modifierPayeur":
      return { ...saisie, payeur: { ...saisie.payeur, [action.champ]: action.valeur } };
    case "definirAccordPayeur":
      return { ...saisie, payeur: { ...saisie.payeur, accordInformation: action.valeur } };
    case "modifierParticipant":
      return modifierParticipant(saisie, action.cle, action.champs);
    case "ajouterParticipant":
      if (!peutAjouter(saisie)) return saisie;
      return {
        ...saisie,
        participants: [
          ...saisie.participants,
          participantVierge(saisie.prochaineCle, saisie.participants[0].club),
        ],
        prochaineCle: saisie.prochaineCle + 1,
      };
    case "retirerParticipant":
      if (!peutRetirer(saisie, action.cle)) return saisie;
      return {
        ...saisie,
        participants: saisie.participants.filter((p) => p.cle !== action.cle),
      };
    case "definirPayeurParticipe":
      return definirPayeurParticipe(saisie, action.valeur);
    case "appliquerSejour": {
      const source = saisie.participants.find((p) => p.cle === action.cle);
      if (!source) return saisie;
      const sejour = Object.fromEntries(
        CHAMPS_SEJOUR_PARTAGES.map((champ) => [champ, source[champ]]),
      );
      return {
        ...saisie,
        participants: saisie.participants.map((p) => ({ ...p, ...sejour })),
      };
    }
    case "definirConsentement":
      return { ...saisie, consentement: action.valeur };
    case "remplacer":
      return action.saisie;
    case "reinitialiser":
      return saisieInitiale();
  }
}
