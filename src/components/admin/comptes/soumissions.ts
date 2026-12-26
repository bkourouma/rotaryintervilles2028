"use server";

// Chaque fonction exportée est un point d’entrée public : les droits sont vérifiés par les
// actions du moteur qu’elle appelle (ou par `exigerCompte`).
import { redirect } from "next/navigation";

import {
  changerMonMotDePasse,
  creerCompte,
  desactiverCompte,
  reactiverCompte,
  reinitialiserMotDePasse,
} from "@/server/actions/comptes";
import { connecterComite } from "@/server/actions/session";

import { conclure } from "../conclure";
import type { EtatFormulaire } from "../etatFormulaire";
import { exigerCompte } from "../garde";
import { ACCUEIL_COMITE } from "../url";
import { masquerRappelPour, oublierRecherches } from "./cookiesComite";
import { FAITS_COMPTES } from "./faits";

const texte = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

export async function soumettreConnexion(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const email = texte(formulaire, "email");
  const resultat = await connecterComite({
    email,
    motDePasse: texte(formulaire, "motDePasse"),
  });
  // Le mot de passe n’est jamais renvoyé au formulaire.
  if (!resultat.ok) return { erreurs: resultat.erreurs, valeurs: { email } };
  // La session précédente a pu expirer sans déconnexion : ses recherches ne restent pas.
  await oublierRecherches();
  redirect(ACCUEIL_COMITE);
}

export async function soumettreCreation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerCompte({
    nom: texte(formulaire, "nom"),
    email: texte(formulaire, "email"),
    role: texte(formulaire, "role"),
    motDePasse: texte(formulaire, "motDePasse"),
  });
  return conclure(resultat, formulaire, FAITS_COMPTES["compte-cree"], {
    conserver: ["nom", "email", "role"],
  });
}

const PAS_SOI_MEME =
  "Vous ne pouvez pas désactiver votre propre compte. Demandez-le à un autre administrateur.";

export async function soumettreDesactivation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const { acteur } = await exigerCompte();
  const compteId = texte(formulaire, "compteId");
  if (compteId === acteur) return { erreurs: { _global: [PAS_SOI_MEME] } };
  return conclure(
    await desactiverCompte(compteId),
    formulaire,
    FAITS_COMPTES["compte-desactive"],
  );
}

export async function soumettreReactivation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  return conclure(
    await reactiverCompte(texte(formulaire, "compteId")),
    formulaire,
    FAITS_COMPTES["compte-reactive"],
  );
}

export async function soumettreReinitialisation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  return conclure(
    await reinitialiserMotDePasse(
      texte(formulaire, "compteId"),
      texte(formulaire, "motDePasse"),
    ),
    formulaire,
    FAITS_COMPTES["mot-de-passe-reinitialise"],
  );
}

const CONFIRMATION_DIFFERENTE =
  "Les deux saisies du nouveau mot de passe ne sont pas identiques.";

export async function soumettreChangement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const { acteur } = await exigerCompte();
  const nouveauMotDePasse = texte(formulaire, "nouveauMotDePasse");
  // Le moteur compare en NFC : la confirmation aussi.
  if (nouveauMotDePasse.normalize("NFC") !== texte(formulaire, "confirmation").normalize("NFC")) {
    return { erreurs: { confirmation: [CONFIRMATION_DIFFERENTE] } };
  }
  const resultat = await changerMonMotDePasse({
    ancienMotDePasse: texte(formulaire, "ancienMotDePasse"),
    nouveauMotDePasse,
  });
  if (resultat.ok) await masquerRappelPour(acteur);
  return conclure(resultat, formulaire, FAITS_COMPTES["mot-de-passe-change"]);
}

export async function masquerRappel(): Promise<void> {
  const { acteur } = await exigerCompte();
  await masquerRappelPour(acteur);
}
