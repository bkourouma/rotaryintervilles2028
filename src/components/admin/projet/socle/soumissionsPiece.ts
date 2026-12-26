"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import { supprimerPieceJointe } from "@/server/projet/actions/pieces-jointes";

import { conclureProjet, type EtatProjet } from "./conclure";

export async function soumettreRetraitPiece(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await supprimerPieceJointe(formulaire.get("pieceJointeId"));
  return conclureProjet(resultat, formulaire, "piece-retiree");
}
