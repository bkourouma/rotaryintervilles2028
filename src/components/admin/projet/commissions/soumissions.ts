"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session et le droit (administrateur).
import {
  accorderTresorerie,
  ajouterAppartenance,
  changerRoleCommission,
  retirerAppartenance,
  retirerTresorerie,
} from "@/server/projet/actions/appartenances";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "../socle/faits";
import { PARAMETRES_PROJET } from "../socle/retour";

const lire = (formulaire: FormData, nom: string) => formulaire.get(nom) ?? undefined;

const cible = (formulaire: FormData) => ({
  compteId: lire(formulaire, "compteId"),
  commission: lire(formulaire, "commission"),
});

export async function soumettreAjout(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await ajouterAppartenance({
    ...cible(formulaire),
    role: lire(formulaire, "role"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["membre-ajoute"], {
    conserver: ["compteId", "role"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreRole(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await changerRoleCommission({
    ...cible(formulaire),
    role: lire(formulaire, "role"),
  });
  return conclure(resultat, formulaire, FAITS_PROJET["role-change"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreRetrait(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerAppartenance(cible(formulaire));
  return conclure(resultat, formulaire, FAITS_PROJET["membre-retire"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreTresorerie(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderTresorerie(lire(formulaire, "compteId"));
  return conclure(resultat, formulaire, FAITS_PROJET["tresorerie-accordee"], {
    conserver: ["compteId"],
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreFinTresorerie(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerTresorerie(lire(formulaire, "compteId"));
  return conclure(resultat, formulaire, FAITS_PROJET["tresorerie-retiree"], {
    parametres: PARAMETRES_PROJET,
  });
}
