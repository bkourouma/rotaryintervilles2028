// Ce qui part au serveur et le total montré tant que le serveur n'a pas répondu.
import { formules } from "@/content/formules";

import {
  participantsInscrits,
  type Identite,
  type ParticipantSaisie,
  type Saisie,
} from "./saisie";

export interface EntreeDossier {
  type: Saisie["type"];
  payeur: Identite;
  participants: Omit<ParticipantSaisie, "cle">[];
}

/** L'objet attendu par `creerDossier`. Aucun montant. */
export function versEntree(saisie: Saisie): EntreeDossier {
  const inscrits = participantsInscrits(saisie);
  // Payeur et participant d’une même personne : même source, donc même accord (le serveur
  // ne les réunit que s’ils sont égaux).
  const { nom, prenoms, email, telephone, accordInformation } =
    saisie.type === "GROUPE" ? saisie.payeur : inscrits[0];
  return {
    type: saisie.type,
    payeur: { nom, prenoms, email, telephone, accordInformation },
    // Champs nommés un à un : rien d'autre ne part.
    participants: inscrits.map((p) => ({
      nom: p.nom,
      prenoms: p.prenoms,
      email: p.email,
      telephone: p.telephone,
      qualite: p.qualite,
      club: p.club,
      fonctionClub: p.fonctionClub,
      formule: p.formule,
      tailleTshirt: p.tailleTshirt,
      restrictionsAlimentaires: p.restrictionsAlimentaires,
      jourArrivee: p.jourArrivee,
      modeTransport: p.modeTransport,
      hebergement: p.hebergement,
      besoinNavette: p.besoinNavette,
      sortieAgroforesterie: p.sortieAgroforesterie,
      apresMidiBogats: p.apresMidiBogats,
      accordInformation: p.accordInformation,
    })),
  };
}

/** Total d'affichage ; sans formule, une personne compte 0. */
export function totalAffiche(saisie: Saisie): number {
  return participantsInscrits(saisie).reduce(
    (total, p) =>
      total + (formules.find((f) => f.code === p.formule)?.tarifFcfa ?? 0),
    0,
  );
}
