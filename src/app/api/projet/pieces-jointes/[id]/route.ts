// GET /api/projet/pieces-jointes/[id] : seul chemin de téléchargement d'une pièce jointe.
// Session et droits revérifiés à chaque appel.
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { pieceTelechargeable } from "@/server/projet/pieces-jointes";
import { profilConnecte } from "@/server/projet/profil";
import { refusEnvoi, reponseTelechargement } from "@/server/projet/stockage";
import { pieceJointeIdSchema } from "@/server/projet/validation/pieces-jointes";

/** Une seule réponse pour absente, retirée, interdite ou manquante sur le disque. */
const INTROUVABLE = "Ce fichier est introuvable.";

// Déclaré pour que Next ne serve pas HEAD avec GET : ni journal ni lecture du fichier.
export function HEAD(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET", "Cache-Control": "no-store" },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const profil = await profilConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);

    const id = pieceJointeIdSchema.safeParse((await params).id);
    const piece = id.success ? await pieceTelechargeable(profil, id.data) : null;
    if (!piece) return refusEnvoi(404, INTROUVABLE);
    return await reponseTelechargement(piece);
  } catch (erreur) {
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[pieces-jointes] téléchargement : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}
