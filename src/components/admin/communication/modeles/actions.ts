"use server";

// Commandes des modèles. Les droits sont vérifiés par les actions du moteur.
import {
  creerModele,
  modifierModele,
  supprimerModele,
} from "@/server/communication/actions/modeles";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { CHEMINS_MODELES } from "./chemins";
import { FAITS_MODELES } from "./faits";
import { CHAMPS_MODELE, lireFormulaireModele } from "./formulaire";

const identifiant = (formulaire: FormData): string => String(formulaire.get("id") ?? "");

export async function soumettreCreation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerModele(lireFormulaireModele(formulaire));
  return conclure(resultat, formulaire, FAITS_MODELES.cree, {
    conserver: CHAMPS_MODELE,
    destination: ({ id }) => CHEMINS_MODELES.fiche(id),
  });
}

export async function soumettreModification(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierModele({
    id: identifiant(formulaire),
    ...lireFormulaireModele(formulaire),
  });
  return conclure(resultat, formulaire, FAITS_MODELES.modifie, { conserver: CHAMPS_MODELE });
}

export async function soumettreSuppression(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerModele(identifiant(formulaire));
  return conclure(resultat, formulaire, FAITS_MODELES.supprime, {
    destination: CHEMINS_MODELES.liste,
  });
}
