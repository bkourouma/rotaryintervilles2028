// Déclenchement des rappels par un planificateur externe, par POST, avec l'en-tête
// `Authorization: Bearer <CRON_SECRET>`. Sans secret d'au moins 32 caractères, la route
// refuse tout. La réponse ne contient que des nombres.
import { autorise, refuser, SANS_CACHE } from "@/server/planificateur";
import { executerRappels } from "@/server/projet/rappels";

export async function POST(request: Request): Promise<Response> {
  if (!autorise(request)) return refuser();
  try {
    return Response.json({ ok: true, ...(await executerRappels()) }, { headers: SANS_CACHE });
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[rappels] Traitement interrompu : ${type}`);
    return Response.json(
      { ok: false, erreurs: { _global: ["Les rappels n’ont pas pu être traités."] } },
      { status: 500, headers: SANS_CACHE },
    );
  }
}
