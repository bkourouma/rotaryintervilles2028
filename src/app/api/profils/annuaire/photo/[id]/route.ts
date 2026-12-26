// GET /api/profils/annuaire/photo/[id]?taille=160|480|960 : tout compte actif.
import { servirPhotoAnnuaire } from "@/server/profils/routes";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return servirPhotoAnnuaire(request, (await params).id);
}
