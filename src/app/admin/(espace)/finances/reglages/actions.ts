"use server";

import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { FAITS_ARRETES } from "@/components/admin/finances/arretes/faits";
import { lireActivation } from "@/components/admin/finances/arretes/logique";
import { FAITS_FINANCES } from "@/components/admin/finances/faits";
import {
  creerCategorieRecette,
  definirExercice,
  modifierCategorieRecette,
} from "@/server/budget/actions/parametres";
import {
  accorderTresorerie,
  retirerTresorerie,
} from "@/server/projet/actions/appartenances";
import { reglerSeuilApprobation } from "@/server/projet/actions/budget";

export async function enregistrerSeuil(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reglerSeuilApprobation({
    seuilFcfa: formulaire.get("seuilFcfa"),
  });
  return conclure(
    resultat,
    formulaire,
    ({ seuilFcfa }) => FAITS_FINANCES["seuil-enregistre"](seuilFcfa),
    { conserver: ["seuilFcfa"] },
  );
}

export async function accorder(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderTresorerie(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_FINANCES["tresorerie-accordee"]);
}

export async function retirer(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerTresorerie(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_FINANCES["tresorerie-retiree"]);
}

export async function enregistrerExercice(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await definirExercice({
    dateDebut: formulaire.get("dateDebut") ?? undefined,
    dateFin: formulaire.get("dateFin") ?? undefined,
  });
  return conclure(
    resultat,
    formulaire,
    ({ dateDebut, dateFin }) => FAITS_ARRETES["exercice-enregistre"](!dateDebut && !dateFin),
    { conserver: ["dateDebut", "dateFin"] },
  );
}

export async function creerCategorie(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerCategorieRecette({ libelle: formulaire.get("libelle") });
  return conclure(resultat, formulaire, FAITS_ARRETES["categorie-creee"], {
    conserver: ["libelle"],
  });
}

export async function renommerCategorie(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierCategorieRecette({
    categorieId: formulaire.get("categorieId"),
    libelle: formulaire.get("libelle"),
  });
  return conclure(resultat, formulaire, FAITS_ARRETES["categorie-renommee"], {
    conserver: ["libelle"],
  });
}

export async function changerActivation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const active = lireActivation(formulaire.get("active"));
  const resultat = await modifierCategorieRecette({
    categorieId: formulaire.get("categorieId"),
    active,
  });
  return conclure(
    resultat,
    formulaire,
    active ? FAITS_ARRETES["categorie-reactivee"] : FAITS_ARRETES["categorie-desactivee"],
  );
}
