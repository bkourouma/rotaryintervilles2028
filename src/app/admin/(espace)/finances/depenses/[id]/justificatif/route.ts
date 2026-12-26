// Envoi d’un justificatif sans JavaScript : relais vers la route du contrat, puis retour à la
// fiche. Origine, session et droits sont vérifiés par cette route.
import { FAITS_FINANCES } from "@/components/admin/finances/faits";
import { relayer } from "@/components/admin/documents/partage/relais";
import {
  estIdentifiant,
  lienDepense,
} from "@/components/admin/finances/depenses/logique";
import { POST as recevoir } from "@/app/api/projet/pieces-jointes/route";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!estIdentifiant(id)) return new Response(null, { status: 404 });
  return relayer(request, {
    traiter: (entrante) => {
      const cible = new URL(
        `/api/projet/pieces-jointes?depenseId=${id}`,
        entrante.url,
      );
      // `duplex` est exigé pour transmettre un corps en flux ; absent des types du DOM.
      const init: RequestInit & { duplex: "half" } = {
        method: "POST",
        headers: entrante.headers,
        body: entrante.body,
        duplex: "half",
      };
      return recevoir(new Request(cible, init));
    },
    retour: lienDepense(id),
    succes: () => ({
      destination: lienDepense(id),
      fait: FAITS_FINANCES["justificatif-ajoute"],
    }),
  });
}
