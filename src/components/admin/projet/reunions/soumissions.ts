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

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "../socle/faits";
import { PARAMETRES_PROJET } from "../socle/retour";
import { CHAMPS_CONSERVES, lireSaisieCompteRendu, remettreRangs } from "./saisies";

const RACINE = "/admin/projet/reunions";

export async function soumettreCreation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const { entree, rangs } = lireSaisieCompteRendu(formulaire);
  const resultat = await creerCompteRendu(entree);
  return conclure(
    resultat.ok ? resultat : { ok: false, erreurs: remettreRangs(resultat.erreurs, rangs) },
    formulaire,
    FAITS_PROJET["compte-rendu-cree"],
    { conserver: CHAMPS_CONSERVES, destination: ({ id }) => `${RACINE}/${id}` },
  );
}

export async function soumettreModification(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = String(formulaire.get("id") ?? "");
  const { entree, rangs } = lireSaisieCompteRendu(formulaire);
  const resultat = await modifierCompteRendu({ id, ...entree });
  return conclure(
    resultat.ok ? resultat : { ok: false, erreurs: remettreRangs(resultat.erreurs, rangs) },
    formulaire,
    FAITS_PROJET["compte-rendu-enregistre"],
    { conserver: CHAMPS_CONSERVES, destination: ({ id }) => `${RACINE}/${id}` },
  );
}

export async function soumettrePublication(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await validerCompteRendu(formulaire.get("id"));
  return conclure(resultat, formulaire, FAITS_PROJET["compte-rendu-publie"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreReouverture(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await rouvrirCompteRendu(formulaire.get("id"));
  return conclure(resultat, formulaire, FAITS_PROJET["compte-rendu-brouillon"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreSuppression(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerCompteRendu(formulaire.get("id"));
  return conclure(resultat, formulaire, FAITS_PROJET["compte-rendu-supprime"], {
    destination: RACINE,
  });
}

export async function soumettreConversion(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const champs = ["titre", "commission", "responsableId", "echeance", "priorite"] as const;
  const resultat = await convertirActionEnActivite({
    actionId: formulaire.get("actionId"),
    ...Object.fromEntries(champs.map((nom) => [nom, formulaire.get(nom) ?? undefined])),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["action-convertie"], {
    conserver: champs,
    parametres: PARAMETRES_PROJET,
  });
}
