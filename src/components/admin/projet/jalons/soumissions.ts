"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session et le droit.
import {
  changerStatutJalon,
  creerJalon,
  modifierJalon,
  supprimerJalon,
} from "@/server/projet/actions/jalons";

import { conclureProjet, type EtatProjet } from "../socle/conclure";
import { CHAMPS_JALON_CONSERVES, lireSaisieJalon } from "./saisies";

export async function soumettreCreationJalon(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await creerJalon(lireSaisieJalon(formulaire));
  return conclureProjet(resultat, formulaire, "jalon-cree", CHAMPS_JALON_CONSERVES);
}

export async function soumettreModificationJalon(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await modifierJalon({
    id: formulaire.get("id"),
    ...lireSaisieJalon(formulaire),
  });
  return conclureProjet(resultat, formulaire, "jalon-modifie", CHAMPS_JALON_CONSERVES);
}

export async function soumettreStatutJalon(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await changerStatutJalon({
    id: formulaire.get("id"),
    statut: formulaire.get("statut"),
  });
  return conclureProjet(resultat, formulaire, "jalon-statut-change", ["statut"]);
}

export async function soumettreSuppressionJalon(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await supprimerJalon(formulaire.get("jalonId"));
  return conclureProjet(resultat, formulaire, "jalon-supprime");
}
