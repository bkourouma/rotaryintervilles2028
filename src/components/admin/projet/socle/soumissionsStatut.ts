"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import { changerStatutActivite } from "@/server/projet/actions/activites";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "./faits";
import { PARAMETRES_PROJET } from "./retour";

export async function soumettreStatut(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await changerStatutActivite({
    id: formulaire.get("id"),
    statut: formulaire.get("statut"),
    motifBlocage: formulaire.get("motifBlocage") ?? undefined,
  });
  return conclure(resultat, formulaire, FAITS_PROJET["activite-statut-change"], {
    conserver: ["statut", "motifBlocage"],
    parametres: PARAMETRES_PROJET,
  });
}
