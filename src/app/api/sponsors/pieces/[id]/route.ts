// GET /api/sponsors/pieces/[id] : seul chemin de téléchargement d'un justificatif ou d'une
// preuve. Session et habilitation « sponsoring » revérifiées à chaque appel.
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { refusEnvoi, reponseTelechargement } from "@/server/projet/stockage";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { pieceTelechargeable } from "@/server/sponsors/pieces";
import { pieceIdSchema } from "@/server/sponsors/validation/pieces";

/** Une seule réponse pour absente, retirée ou manquante sur le disque. */
const INTROUVABLE = "Ce fichier est introuvable.";

// Déclaré pour que Next ne serve pas HEAD avec GET, fichier ouvert.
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
    const profil = await profilSponsoringConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);

    const id = pieceIdSchema.safeParse((await params).id);
    // Lève `AccesRefuseError` pour un compte non habilité, sans dire si la pièce existe.
    const piece = await pieceTelechargeable(profil, id.success ? id.data : "");
    return piece ? await reponseTelechargement(piece) : refusEnvoi(404, INTROUVABLE);
  } catch (erreur) {
    if (erreur instanceof AccesRefuseError) return refusEnvoi(403, erreur.message);
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[sponsors] téléchargement d'une pièce : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}
