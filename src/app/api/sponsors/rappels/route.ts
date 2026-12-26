// Notifications des relances dues, déclenchées par un planificateur externe, par POST,
// avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. Sans secret d'au moins 32
// caractères, la route refuse tout. La réponse ne contient que des nombres.
import { autorise, refuser, SANS_CACHE } from "@/server/planificateur";
import { emettreRelances } from "@/server/sponsors/echanges/relances";

export async function POST(request: Request): Promise<Response> {
  if (!autorise(request)) return refuser();
  try {
    const notifications = await emettreRelances();
    return Response.json({ ok: true, notifications }, { headers: SANS_CACHE });
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[rappels sponsors] Traitement interrompu : ${type}`);
    return Response.json(
      { ok: false, erreurs: { _global: ["Les relances n’ont pas pu être traitées."] } },
      { status: 500, headers: SANS_CACHE },
    );
  }
}
