"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session et le droit.
import {
  changerStatutJalon,
  creerJalon,
  modifierJalon,
  supprimerJalon,
} from "@/server/projet/actions/jalons";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "../socle/faits";
import { PARAMETRES_PROJET } from "../socle/retour";
import { CHAMPS_JALON_CONSERVES, lireSaisieJalon } from "./saisies";

export async function soumettreCreationJalon(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerJalon(lireSaisieJalon(formulaire));
  return conclure(resultat, formulaire, FAITS_PROJET["jalon-cree"], {
    conserver: CHAMPS_JALON_CONSERVES,
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreModificationJalon(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierJalon({
    id: formulaire.get("id"),
    ...lireSaisieJalon(formulaire),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["jalon-modifie"], {
    conserver: CHAMPS_JALON_CONSERVES,
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreStatutJalon(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await changerStatutJalon({
    id: formulaire.get("id"),
    statut: formulaire.get("statut"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["jalon-statut-change"], {
    conserver: ["statut"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreSuppressionJalon(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerJalon(formulaire.get("jalonId"));
  return conclure(resultat, formulaire, FAITS_PROJET["jalon-supprime"], {
    parametres: PARAMETRES_PROJET,
  });
}
