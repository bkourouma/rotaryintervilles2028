// GET /api/profils/photo/[id]?taille=160|480|960 : PUBLIQUE, profils publics seulement.
import { servirPhotoPublique } from "@/server/profils/routes";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return servirPhotoPublique(request, (await params).id);
}
