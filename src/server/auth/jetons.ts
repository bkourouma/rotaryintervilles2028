import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** L'usage est signé : un jeton d'appareil ne peut pas servir de session. */
export type UsageJeton = "session" | "appareil";

/** Compte auquel un jeton est lié, dans l'état de ses accès à l'émission. */
export interface Porteur {
  id: string;
  versionSession: number;
}

export interface Jeton {
  id: string;
  porteur: Porteur;
}

export const DUREES_MS: Record<UsageJeton, number> = {
  session: 8 * 60 * 60 * 1000,
  appareil: 180 * 24 * 60 * 60 * 1000,
};

// expiration (ms) . identifiant aléatoire . compte . version . signature HMAC-SHA256
const FORMAT = /^(\d{1,15})\.([\w-]{22})\.([\w-]{1,64})\.(\d{1,10})\.([\w-]{43})$/;

function signature(usage: UsageJeton, contenu: string, cle: Buffer) {
  return createHmac("sha256", cle).update(`${usage}|${contenu}`).digest("base64url");
}

export function signerJeton(usage: UsageJeton, porteur: Porteur, cle: Buffer): string {
  const expiration = Date.now() + DUREES_MS[usage];
  const id = randomBytes(16).toString("base64url");
  const contenu = `${expiration}.${id}.${porteur.id}.${porteur.versionSession}`;
  return `${contenu}.${signature(usage, contenu, cle)}`;
}

/**
 * Renvoie le contenu d'un jeton authentique et non expiré, sinon `null`.
 * L'appelant doit encore comparer le porteur au compte lu en base.
 */
export function verifierJeton(
  usage: UsageJeton,
  jeton: string | undefined,
  cle: Buffer,
): Jeton | null {
  const parties = FORMAT.exec(jeton ?? "");
  if (!parties) return null;
  const [, expiration, id, compte, version, recue] = parties;
  const attendue = signature(usage, `${expiration}.${id}.${compte}.${version}`, cle);
  if (!timingSafeEqual(Buffer.from(recue), Buffer.from(attendue))) return null;

  // La borne haute applique aussi aux jetons déjà émis une durée raccourcie depuis.
  const reste = Number(expiration) - Date.now();
  if (reste <= 0 || reste > DUREES_MS[usage]) return null;
  return { id, porteur: { id: compte, versionSession: Number(version) } };
}
