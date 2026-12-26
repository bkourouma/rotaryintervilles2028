// POST /api/profils/photo (multipart, champ « fichier », `?compteId=` facultatif) : voir
// `src/server/profils/README.md`.
import { recevoirPhoto } from "@/server/profils/routes";

export function POST(request: Request): Promise<Response> {
  return recevoirPhoto(request);
}
