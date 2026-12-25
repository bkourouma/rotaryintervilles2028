"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet` ou `lectureProjet`. L'envoi et le téléchargement passent par les routes
// `/api/projet/pieces-jointes` (les actions serveur sont limitées à 1 Mo).
import { ecritureProjet, lectureProjet, type Resultat } from "../action";
import * as pieces from "../pieces-jointes";
import * as schemas from "../validation/pieces-jointes";

export async function lirePiecesJointes(
  parent: unknown,
): Promise<Resultat<{ pieces: pieces.PieceVue[]; peutJoindre: boolean }>> {
  return lectureProjet(schemas.parentPieceSchema, parent, pieces.listerPieces);
}

export async function supprimerPieceJointe(pieceJointeId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.pieceJointeIdSchema,
    pieceJointeId,
    pieces.supprimerPiece,
    "pieceJointeId",
  );
}
