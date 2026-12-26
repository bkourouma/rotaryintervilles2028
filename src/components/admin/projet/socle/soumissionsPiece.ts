"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import { supprimerPieceJointe } from "@/server/projet/actions/pieces-jointes";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "./faits";
import { PARAMETRES_PROJET } from "./retour";

export async function soumettreRetraitPiece(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerPieceJointe(formulaire.get("pieceJointeId"));
  return conclure(resultat, formulaire, FAITS_PROJET["piece-retiree"], {
    parametres: PARAMETRES_PROJET,
  });
}
