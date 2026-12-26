// Envoi d’une photo sans JavaScript (`?compteId=` pour la correction par un administrateur) :
// voir `components/admin/profils/edition/relais.ts`.
import { relayerPhoto } from "@/components/admin/profils/edition/relais";

export function POST(request: Request): Promise<Response> {
  return relayerPhoto(request);
}
