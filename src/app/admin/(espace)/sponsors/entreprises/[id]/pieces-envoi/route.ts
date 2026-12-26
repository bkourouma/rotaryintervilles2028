// Envoi d’un justificatif ou d’une preuve sans JavaScript : relais vers la route du contrat,
// puis retour à la fiche. Origine, session, droits et parent sont vérifiés par cette route.
import { relayer } from "@/components/admin/documents/partage/relais";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import { estIdentifiantPiece } from "@/components/admin/sponsors/pieces/logique";
import { FAITS_SUIVI } from "@/components/admin/sponsors/suivi/faits";
import { POST as recevoir } from "@/app/api/sponsors/pieces/route";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!estIdentifiantPiece(id)) return new Response(null, { status: 404 });
  const fiche = lienEntreprise(id);
  return relayer(request, {
    traiter: (entrante) => {
      // La requête d’origine porte `versementId` ou `contrepartieId`, repris tels quels.
      const cible = new URL(`/api/sponsors/pieces${new URL(entrante.url).search}`, entrante.url);
      // `duplex` est exigé pour transmettre un corps en flux ; absent des types du DOM.
      const init: RequestInit & { duplex: "half" } = {
        method: "POST",
        headers: entrante.headers,
        body: entrante.body,
        duplex: "half",
      };
      return recevoir(new Request(cible, init));
    },
    retour: fiche,
    succes: () => ({ destination: fiche, fait: FAITS_SUIVI["piece-ajoutee"] }),
  });
}
