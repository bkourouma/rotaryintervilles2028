"use server";

// Points d’entrée PUBLICS de la fiche et de ses formulaires : le moteur vérifie la session et
// le droit ; ici on ne fait que convertir le formulaire.
import { lienActivite } from "../socle/CarteActivite";
import { conclureProjet, type EtatProjet } from "../socle/conclure";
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
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await creerActivite(lireSaisieActivite(formulaire));
  return conclureProjet(
    resultat,
    formulaire,
    "activite-creee",
    CHAMPS_ACTIVITE,
    resultat.ok ? lienActivite(resultat.id) : undefined,
  );
}

export async function soumettreModification(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await modifierActivite({
    id: formulaire.get("id"),
    ...lireSaisieActivite(formulaire),
  });
  // Le champ `retour` porte la fiche.
  return conclureProjet(resultat, formulaire, "activite-modifiee", CHAMPS_ACTIVITE);
}

export async function soumettreAvancement(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await modifierAvancementActivite({
    id: formulaire.get("id"),
    avancement: formulaire.get("avancement"),
  });
  return conclureProjet(resultat, formulaire, "avancement-enregistre", ["avancement"]);
}

export async function soumettreCochage(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const faite = formulaire.get("faite") === "true";
  const resultat = await cocherSousTache({ id: formulaire.get("id"), faite });
  return conclureProjet(resultat, formulaire, faite ? "sous-tache-cochee" : "sous-tache-decochee");
}

export async function soumettreAjoutSousTache(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await ajouterSousTache({
    activiteId: formulaire.get("activiteId"),
    libelle: formulaire.get("libelle"),
  });
  return conclureProjet(resultat, formulaire, "sous-tache-ajoutee", ["libelle"]);
}

export async function soumettreRenommage(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await renommerSousTache({
    id: formulaire.get("id"),
    libelle: formulaire.get("libelle"),
  });
  return conclureProjet(resultat, formulaire, "sous-tache-renommee", ["libelle"]);
}

export async function soumettreOrdre(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await ordonnerSousTaches({
    activiteId: formulaire.get("activiteId"),
    sousTacheIds: String(formulaire.get("ordre") ?? "").split(","),
  });
  return conclureProjet(resultat, formulaire, "sous-tache-deplacee");
}

export async function soumettreSuppressionSousTache(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await supprimerSousTache(formulaire.get("id"));
  return conclureProjet(resultat, formulaire, "sous-tache-supprimee");
}

export async function soumettreCommentaire(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await ajouterCommentaire({
    activiteId: formulaire.get("activiteId"),
    texte: formulaire.get("texte"),
    mentionIds: formulaire.getAll("mentionIds"),
  });
  return conclureProjet(resultat, formulaire, "commentaire-ajoute", ["texte", "mentionIds"]);
}

export async function soumettreModificationCommentaire(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await modifierCommentaire({
    id: formulaire.get("id"),
    texte: formulaire.get("texte"),
    mentionIds: formulaire.getAll("mentionIds"),
  });
  return conclureProjet(resultat, formulaire, "commentaire-modifie", ["texte", "mentionIds"]);
}

export async function soumettreSuppressionCommentaire(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await supprimerCommentaire(formulaire.get("id"));
  return conclureProjet(resultat, formulaire, "commentaire-supprime");
}
