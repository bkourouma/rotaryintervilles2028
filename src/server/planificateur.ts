// Contrôle commun des routes appelées par un planificateur externe, sans session : en-tête
// `Authorization: Bearer <CRON_SECRET>`. Sans secret d'au moins 32 caractères, tout est refusé.
import { createHash, timingSafeEqual } from "node:crypto";

const LONGUEUR_MIN_SECRET = 32;

export const SANS_CACHE = { "Cache-Control": "no-store" };

const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest();

export function autorise(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < LONGUEUR_MIN_SECRET) return false;
  const jeton = /^Bearer +(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  // Empreintes de même longueur : la comparaison ne révèle rien par sa durée.
  return jeton !== undefined && timingSafeEqual(empreinte(jeton), empreinte(secret));
}

export function refuser(): Response {
  return Response.json(
    { ok: false, erreurs: { _global: ["Accès refusé."] } },
    { status: 401, headers: SANS_CACHE },
  );
}
