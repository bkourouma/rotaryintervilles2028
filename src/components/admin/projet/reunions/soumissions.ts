"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session et le droit.
import {
  convertirActionEnActivite,
  creerCompteRendu,
  modifierCompteRendu,
  rouvrirCompteRendu,
  supprimerCompteRendu,
  validerCompteRendu,
} from "@/server/projet/actions/reunions";

import { conclureProjet, type EtatProjet } from "../socle/conclure";
import { CHAMPS_CONSERVES, lireSaisieCompteRendu, remettreRangs } from "./saisies";

const RACINE = "/admin/projet/reunions";

export async function soumettreCreation(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const { entree, rangs } = lireSaisieCompteRendu(formulaire);
  const resultat = await creerCompteRendu(entree);
  return conclureProjet(
    resultat.ok ? resultat : { ok: false, erreurs: remettreRangs(resultat.erreurs, rangs) },
    formulaire,
    "compte-rendu-cree",
    CHAMPS_CONSERVES,
    resultat.ok ? `${RACINE}/${resultat.id}` : undefined,
  );
}

export async function soumettreModification(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const id = String(formulaire.get("id") ?? "");
  const { entree, rangs } = lireSaisieCompteRendu(formulaire);
  const resultat = await modifierCompteRendu({ id, ...entree });
  return conclureProjet(
    resultat.ok ? resultat : { ok: false, erreurs: remettreRangs(resultat.erreurs, rangs) },
    formulaire,
    "compte-rendu-enregistre",
    CHAMPS_CONSERVES,
    resultat.ok ? `${RACINE}/${resultat.id}` : undefined,
  );
}

export async function soumettrePublication(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await validerCompteRendu(formulaire.get("id"));
  return conclureProjet(resultat, formulaire, "compte-rendu-publie");
}

export async function soumettreReouverture(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await rouvrirCompteRendu(formulaire.get("id"));
  return conclureProjet(resultat, formulaire, "compte-rendu-brouillon");
}

export async function soumettreSuppression(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await supprimerCompteRendu(formulaire.get("id"));
  return conclureProjet(resultat, formulaire, "compte-rendu-supprime", [], RACINE);
}

export async function soumettreConversion(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const champs = ["titre", "commission", "responsableId", "echeance", "priorite"] as const;
  const resultat = await convertirActionEnActivite({
    actionId: formulaire.get("actionId"),
    ...Object.fromEntries(champs.map((nom) => [nom, formulaire.get(nom) ?? undefined])),
  });
  return conclureProjet(resultat, formulaire, "action-convertie", champs);
}
