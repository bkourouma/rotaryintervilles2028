// Traitement de la file d'envoi par un planificateur externe, par POST, avec l'en-tête
// `Authorization: Bearer <CRON_SECRET>`. Sans secret d'au moins 32 caractères, la route
// refuse tout. La réponse ne contient que des nombres.
import { executerFile } from "@/server/communication/campagnes/lancement";
import { autorise, refuser, SANS_CACHE } from "@/server/planificateur";

export async function POST(request: Request): Promise<Response> {
  if (!autorise(request)) return refuser();
  try {
    return Response.json({ ok: true, ...(await executerFile()) }, { headers: SANS_CACHE });
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[file communication] Traitement interrompu : ${type}`);
    return Response.json(
      { ok: false, erreurs: { _global: ["La file d’envoi n’a pas pu être traitée."] } },
      { status: 500, headers: SANS_CACHE },
    );
  }
}
