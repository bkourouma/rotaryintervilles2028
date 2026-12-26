// Traitement de la file d'envoi par un planificateur externe, par POST, avec l'en-tête
// `Authorization: Bearer <CRON_SECRET>`. Sans secret d'au moins 32 caractères, la route
// refuse tout. La réponse ne contient que des nombres.
import { createHash, timingSafeEqual } from "node:crypto";

import { executerFile } from "@/server/communication/campagnes/lancement";

const LONGUEUR_MIN_SECRET = 32;
const SANS_CACHE = { "Cache-Control": "no-store" };

const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest();

function autorise(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < LONGUEUR_MIN_SECRET) return false;
  const jeton = /^Bearer +(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  // Empreintes de même longueur : la comparaison ne révèle rien par sa durée.
  return jeton !== undefined && timingSafeEqual(empreinte(jeton), empreinte(secret));
}

export async function POST(request: Request): Promise<Response> {
  if (!autorise(request)) {
    return Response.json(
      { ok: false, erreurs: { _global: ["Accès refusé."] } },
      { status: 401, headers: SANS_CACHE },
    );
  }
  try {
    return Response.json({ ok: true, ...(await executerFile()) }, { headers: SANS_CACHE });
  } catch (erreur) {
    // Une erreur Prisma peut contenir des données : seul son type est consigné.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[file communication] Traitement interrompu : ${type}`);
    return Response.json(
      { ok: false, erreurs: { _global: ["La file d'envoi n'a pas pu être traitée."] } },
      { status: 500, headers: SANS_CACHE },
    );
  }
}
