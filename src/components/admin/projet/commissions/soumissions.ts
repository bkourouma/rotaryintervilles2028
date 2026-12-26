"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session et le droit (administrateur).
import {
  accorderTresorerie,
  ajouterAppartenance,
  changerRoleCommission,
  retirerAppartenance,
  retirerTresorerie,
} from "@/server/projet/actions/appartenances";

import { conclureProjet, type EtatProjet } from "../socle/conclure";

const lire = (formulaire: FormData, nom: string) => formulaire.get(nom) ?? undefined;

const cible = (formulaire: FormData) => ({
  compteId: lire(formulaire, "compteId"),
  commission: lire(formulaire, "commission"),
});

export async function soumettreAjout(_etat: EtatProjet, formulaire: FormData): Promise<EtatProjet> {
  const resultat = await ajouterAppartenance({
    ...cible(formulaire),
    role: lire(formulaire, "role"),
  });
  return conclureProjet(resultat, formulaire, "membre-ajoute", ["compteId", "role"]);
}

export async function soumettreRole(_etat: EtatProjet, formulaire: FormData): Promise<EtatProjet> {
  const resultat = await changerRoleCommission({
    ...cible(formulaire),
    role: lire(formulaire, "role"),
  });
  return conclureProjet(resultat, formulaire, "role-change");
}

export async function soumettreRetrait(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await retirerAppartenance(cible(formulaire));
  return conclureProjet(resultat, formulaire, "membre-retire");
}

export async function soumettreTresorerie(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await accorderTresorerie(lire(formulaire, "compteId"));
  return conclureProjet(resultat, formulaire, "tresorerie-accordee", ["compteId"]);
}

export async function soumettreFinTresorerie(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await retirerTresorerie(lire(formulaire, "compteId"));
  return conclureProjet(resultat, formulaire, "tresorerie-retiree");
}
