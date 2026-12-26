"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureSponsoring` ou `lectureSponsoring`. L'envoi et le téléchargement passent par les
// routes `/api/sponsors/pieces` (les actions serveur sont limitées à 1 Mo).
import { ecritureSponsoring, type Resultat } from "../action";
import * as pieces from "../pieces";
import { pieceIdSchema } from "../validation/pieces";

export async function retirerPieceSponsor(pieceId: unknown): Promise<Resultat> {
  return ecritureSponsoring(pieceIdSchema, pieceId, pieces.retirerPiece, "pieceId");
}
