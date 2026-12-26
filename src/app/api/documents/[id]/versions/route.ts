// POST /api/documents/[id]/versions (multipart) : nouvelle version d'un document.
import { recevoirVersion } from "@/server/documents/routes";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return recevoirVersion(request, (await params).id);
}
