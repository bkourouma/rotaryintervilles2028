import { traiterNotification } from "@/server/paiement/rapprochement";

const TAILLE_MAX = 20_000;

const repondre = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** Notification du prestataire de paiement : elle déclenche la relecture de la transaction. */
export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > TAILLE_MAX) return repondre(413);
  try {
    const corps = await request.text();
    if (corps.length > TAILLE_MAX) return repondre(413);
    return repondre(await traiterNotification(corps, request.headers.get("content-type")));
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[paiement] Notification non traitée : ${type}`);
    return repondre(500);
  }
}

/** Contrôle d'accessibilité de l'adresse ; ne lit et ne modifie rien. */
export function GET(): Response {
  return repondre(200);
}

export function HEAD(): Response {
  return repondre(200);
}
