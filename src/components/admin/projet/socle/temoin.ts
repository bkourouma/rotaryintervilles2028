// Témoin d’une réussite de la gestion de projet : même principe que `../../temoin` (jeton tiré
// au sort en cookie, résultat gardé en mémoire, lu une fois), avec son propre cookie.
import { randomBytes, randomUUID } from "node:crypto";

import { cookies, headers } from "next/headers";

import type { CodeFaitProjet } from "./faits";

export const COOKIE_TEMOIN_PROJET = "comite_temoin_projet";
const DUREE_S = 30;

interface Temoin {
  code: CodeFaitProjet;
  acteur: string;
  expiration: number;
}

// L’action et la page peuvent charger deux copies de ce module : le registre est partagé.
const partage = globalThis as unknown as { temoinsProjet?: Map<string, Temoin> };
const temoins = (partage.temoinsProjet ??= new Map<string, Temoin>());

/** À appeler dans une action serveur, une fois l’opération réussie. */
export async function poserTemoinProjet(acteur: string, code: CodeFaitProjet): Promise<void> {
  const maintenant = Date.now();
  for (const [jeton, { expiration }] of temoins) {
    if (expiration <= maintenant) temoins.delete(jeton);
  }
  const jeton = randomBytes(32).toString("base64url");
  temoins.set(jeton, { code, acteur, expiration: maintenant + DUREE_S * 1000 });
  (await cookies()).set(COOKIE_TEMOIN_PROJET, jeton, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: DUREE_S,
  });
}

/** Annonce à afficher à ce compte, ou `null`. Usage unique. */
export async function consommerTemoinProjet(
  acteur: string,
): Promise<{ code: CodeFaitProjet; cle: string } | null> {
  const jeton = (await cookies()).get(COOKIE_TEMOIN_PROJET)?.value;
  if (!jeton) return null;
  // Page chargée d’avance par le navigateur : personne ne la lit encore.
  if ((await headers()).get("sec-purpose")?.includes("prefetch")) return null;

  const temoin = temoins.get(jeton);
  temoins.delete(jeton);
  if (!temoin || temoin.acteur !== acteur || temoin.expiration <= Date.now()) return null;
  return { code: temoin.code, cle: randomUUID() };
}
