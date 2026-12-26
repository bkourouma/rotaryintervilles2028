"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import { changerStatutActivite } from "@/server/projet/actions/activites";

import { conclureProjet, type EtatProjet } from "./conclure";

export async function soumettreStatut(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await changerStatutActivite({
    id: formulaire.get("id"),
    statut: formulaire.get("statut"),
    motifBlocage: formulaire.get("motifBlocage") ?? undefined,
  });
  return conclureProjet(resultat, formulaire, "activite-statut-change", ["statut", "motifBlocage"]);
}
