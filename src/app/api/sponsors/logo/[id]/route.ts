// GET /api/sponsors/logo/[id][?taille=] : route PUBLIQUE, sans session. Ne sert que le logo
// d'un sponsor confirmé et non retiré de l'affichage. `id` est l'identifiant du logo, tiré
// au hasard, jamais celui de l'entreprise.
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { refusEnvoi } from "@/server/projet/stockage";
import { headRefuse, logoIntrouvable, reponseLogo } from "@/server/sponsors/logo/reponse";
import { fichierPublic } from "@/server/sponsors/public";

// Un nouveau logo change d'adresse. Un sponsor retiré quitte la page aussitôt ; seule une
// copie déjà téléchargée peut durer jusqu'à sept jours.
const CACHE = `public, max-age=${7 * 24 * 60 * 60}`;

export function HEAD(): Response {
  return headRefuse();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    const taille = new URL(request.url).searchParams.get("taille");
    const nomStockage = /^[0-9a-f]{32}$/.test(id) ? await fichierPublic(id, taille) : null;
    return nomStockage ? await reponseLogo(nomStockage, CACHE) : logoIntrouvable();
  } catch (erreur) {
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[sponsors] logo public : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}
