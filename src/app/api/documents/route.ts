// POST /api/documents (multipart) : nouveau document. Champs : voir
// `src/server/documents/README.md`.
import { recevoirDocument } from "@/server/documents/routes";

export function POST(request: Request): Promise<Response> {
  return recevoirDocument(request);
}
