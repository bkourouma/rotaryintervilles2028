// Webhook de l'API WhatsApp de Meta. Route publique : GET est authentifié par le jeton
// d'abonnement (WHATSAPP_VERIFY_TOKEN), POST par la signature du corps (WHATSAPP_APP_SECRET).
// Sans ces variables, tout est refusé. Les réponses ne disent jamais pourquoi.
import { secretWebhook } from "@/server/communication/whatsapp/configuration";
import {
  appliquerLivraisons,
  confirmerAbonnement,
  lireSignature,
  signatureValide,
} from "@/server/communication/whatsapp/webhook";

/** Taille maximale d'une notification annoncée par Meta. */
const TAILLE_MAX = 3 * 1024 * 1024;

const EN_TETES = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

const repondre = (status: number) => new Response(null, { status, headers: EN_TETES });

/** Vérification de l'adresse par Meta, à l'enregistrement du webhook. */
export function GET(request: Request): Response {
  const defi = confirmerAbonnement(new URL(request.url).searchParams);
  if (defi === null) return repondre(401);
  return new Response(defi, {
    headers: { ...EN_TETES, "Content-Type": "text/plain; charset=utf-8" },
  });
}

/** Next appellerait GET si la route ne déclarait pas HEAD. */
export function HEAD(): Response {
  return new Response(null, { status: 405, headers: { ...EN_TETES, Allow: "GET, POST" } });
}

/** Octets du corps, ou `null` dès que la taille permise est dépassée. */
async function lireCorps(request: Request): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length") ?? 0) > TAILLE_MAX) return null;
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  // La taille annoncée peut être absente ou fausse : les octets reçus sont comptés.
  for await (const morceau of request.body ?? []) {
    taille += morceau.byteLength;
    if (taille > TAILLE_MAX) return null;
    morceaux.push(morceau);
  }
  return Buffer.concat(morceaux);
}

/** Statuts de livraison. Meta renvoie, jusqu'à 7 jours, toute notification sans réponse 200. */
export async function POST(request: Request): Promise<Response> {
  const secret = secretWebhook();
  const signature = lireSignature(request.headers.get("x-hub-signature-256"));
  if (!secret || !signature) return repondre(401);
  try {
    const corps = await lireCorps(request);
    if (!corps) return repondre(413);
    if (!signatureValide(corps, signature, secret)) return repondre(401);

    let notification: unknown;
    try {
      notification = JSON.parse(corps.toString("utf8"));
    } catch {
      return repondre(400);
    }
    await appliquerLivraisons(notification);
    return repondre(200);
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[whatsapp] Notification non traitée : ${type}`);
    return repondre(500);
  }
}
