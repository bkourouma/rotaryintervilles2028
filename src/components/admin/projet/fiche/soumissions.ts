"use server";

// Points d’entrée PUBLICS de la fiche et de ses formulaires : le moteur vérifie la session et
// le droit ; ici on ne fait que convertir le formulaire.
import { lienActivite } from "../socle/CarteActivite";
import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "../socle/faits";
import { PARAMETRES_PROJET } from "../socle/retour";
import {
  ajouterSousTache,
  cocherSousTache,
  creerActivite,
  modifierActivite,
  modifierAvancementActivite,
  ordonnerSousTaches,
  renommerSousTache,
  supprimerSousTache,
} from "@/server/projet/actions/activites";
import {
  ajouterCommentaire,
  modifierCommentaire,
  supprimerCommentaire,
} from "@/server/projet/actions/commentaires";

import { CHAMPS_ACTIVITE, lireSaisieActivite } from "./saisie";

export async function soumettreCreation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerActivite(lireSaisieActivite(formulaire));
  return conclure(resultat, formulaire, FAITS_PROJET["activite-creee"], {
    conserver: CHAMPS_ACTIVITE,
    destination: ({ id }) => lienActivite(id),
  });
}

export async function soumettreModification(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierActivite({
    id: formulaire.get("id"),
    ...lireSaisieActivite(formulaire),
  });
  // Le champ `retour` porte la fiche.
  return conclure(resultat, formulaire, FAITS_PROJET["activite-modifiee"], {
    conserver: CHAMPS_ACTIVITE,
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreAvancement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierAvancementActivite({
    id: formulaire.get("id"),
    avancement: formulaire.get("avancement"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["avancement-enregistre"], {
    conserver: ["avancement"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreCochage(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const faite = formulaire.get("faite") === "true";
  const resultat = await cocherSousTache({ id: formulaire.get("id"), faite });
  return conclure(
    resultat,
    formulaire,
    FAITS_PROJET[faite ? "sous-tache-cochee" : "sous-tache-decochee"],
    { parametres: PARAMETRES_PROJET },
  );
}

export async function soumettreAjoutSousTache(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await ajouterSousTache({
    activiteId: formulaire.get("activiteId"),
    libelle: formulaire.get("libelle"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["sous-tache-ajoutee"], {
    conserver: ["libelle"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreRenommage(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await renommerSousTache({
    id: formulaire.get("id"),
    libelle: formulaire.get("libelle"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["sous-tache-renommee"], {
    conserver: ["libelle"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreOrdre(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await ordonnerSousTaches({
    activiteId: formulaire.get("activiteId"),
    sousTacheIds: String(formulaire.get("ordre") ?? "").split(","),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["sous-tache-deplacee"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreSuppressionSousTache(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerSousTache(formulaire.get("id"));
  return conclure(resultat, formulaire, FAITS_PROJET["sous-tache-supprimee"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreCommentaire(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await ajouterCommentaire({
    activiteId: formulaire.get("activiteId"),
    texte: formulaire.get("texte"),
    mentionIds: formulaire.getAll("mentionIds"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["commentaire-ajoute"], {
    conserver: ["texte", "mentionIds"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreModificationCommentaire(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierCommentaire({
    id: formulaire.get("id"),
    texte: formulaire.get("texte"),
    mentionIds: formulaire.getAll("mentionIds"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["commentaire-modifie"], {
    conserver: ["texte", "mentionIds"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreSuppressionCommentaire(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerCommentaire(formulaire.get("id"));
  return conclure(resultat, formulaire, FAITS_PROJET["commentaire-supprime"], {
    parametres: PARAMETRES_PROJET,
  });
}
