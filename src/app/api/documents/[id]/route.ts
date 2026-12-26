// GET /api/documents/[id][?version=N] : téléchargement, session et droits revérifiés.
import { telecharger } from "@/server/documents/routes";

// Déclaré pour que Next ne serve pas HEAD avec GET : ni journal ni lecture du fichier.
export function HEAD(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET", "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return telecharger(request, (await params).id);
}
