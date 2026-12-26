"use server";

// Actions du suivi d’une entreprise. Session, droits et validation : le moteur, à chaque fois.
import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import {
  ajouterContrepartie,
  ajouterContrepartiesTypes,
  modifierContrepartie,
  supprimerContrepartie,
} from "@/server/sponsors/actions/contreparties";
import {
  ajouterEchangeSponsor,
  creerActiviteEchange,
  marquerRelanceFaite,
  modifierEchangeSponsor,
} from "@/server/sponsors/actions/echanges";
import {
  ajouterContactSponsor,
  modifierContactSponsor,
  supprimerContactSponsor,
} from "@/server/sponsors/actions/entreprises";

import { FAITS_SUIVI } from "./faits";
import {
  CHAMPS_ACTIVITE,
  CHAMPS_CONTACT,
  CHAMPS_CONTREPARTIE,
  CHAMPS_ECHANGE,
  saisie,
  texte,
} from "./logique";

export async function ajouterContact(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await ajouterContactSponsor({
    entrepriseId: texte(formulaire, "entrepriseId"),
    ...saisie(formulaire, CHAMPS_CONTACT),
    principal: formulaire.has("principal"),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["contact-ajoute"], {
    conserver: [...CHAMPS_CONTACT, "principal"],
  });
}

export async function modifierContact(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await modifierContactSponsor({
    contactId: texte(formulaire, "contactId"),
    ...saisie(formulaire, CHAMPS_CONTACT),
    principal: formulaire.has("principal"),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["contact-modifie"], {
    conserver: [...CHAMPS_CONTACT, "principal"],
  });
}

export async function supprimerContact(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await supprimerContactSponsor(texte(formulaire, "contactId"));
  return conclure(resultat, formulaire, FAITS_SUIVI["contact-supprime"]);
}

export async function ajouterEchange(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await ajouterEchangeSponsor({
    entrepriseId: texte(formulaire, "entrepriseId"),
    ...saisie(formulaire, CHAMPS_ECHANGE),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["echange-ajoute"], {
    conserver: CHAMPS_ECHANGE,
  });
}

export async function modifierEchange(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await modifierEchangeSponsor({
    id: texte(formulaire, "echangeId"),
    ...saisie(formulaire, CHAMPS_ECHANGE),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["echange-modifie"], {
    conserver: CHAMPS_ECHANGE,
  });
}

export async function declarerRelanceFaite(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await marquerRelanceFaite(texte(formulaire, "echangeId"));
  return conclure(resultat, formulaire, FAITS_SUIVI["relance-faite"]);
}

export async function creerActivite(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await creerActiviteEchange({
    echangeId: texte(formulaire, "echangeId"),
    ...saisie(formulaire, CHAMPS_ACTIVITE),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["activite-creee"], {
    conserver: CHAMPS_ACTIVITE,
  });
}

export async function creerContrepartie(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await ajouterContrepartie({
    entrepriseId: texte(formulaire, "entrepriseId"),
    ...saisie(formulaire, CHAMPS_CONTREPARTIE),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["contrepartie-ajoutee"], {
    conserver: CHAMPS_CONTREPARTIE,
  });
}

export async function creerContrepartiesTypes(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await ajouterContrepartiesTypes({
    entrepriseId: texte(formulaire, "entrepriseId"),
    libelles: formulaire.getAll("libelles"),
  });
  return conclure(
    resultat,
    formulaire,
    ({ ajoutees }) => FAITS_SUIVI["contreparties-ajoutees"](ajoutees),
    { conserver: ["libelles"] },
  );
}

export async function enregistrerContrepartie(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await modifierContrepartie({
    id: texte(formulaire, "contrepartieId"),
    ...saisie(formulaire, CHAMPS_CONTREPARTIE),
  });
  return conclure(resultat, formulaire, FAITS_SUIVI["contrepartie-modifiee"], {
    conserver: CHAMPS_CONTREPARTIE,
  });
}

export async function retirerContrepartie(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await supprimerContrepartie(texte(formulaire, "contrepartieId"));
  return conclure(resultat, formulaire, FAITS_SUIVI["contrepartie-supprimee"]);
}
