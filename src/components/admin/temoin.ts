// Témoin d’une action réussie : seule preuve admise pour annoncer un résultat. Une adresse se
// fabrique, pas lui. Le cookie ne porte qu’un jeton tiré au sort ; le résultat, sa référence et
// le compte restent en mémoire du serveur, où la première lecture consomme le témoin.
// Serveur unique (hypothèse de déploiement) : un jeton inconnu n’annonce rien.
import { randomBytes, randomUUID } from "node:crypto";

import { cookies, headers } from "next/headers";

import type { CodeFait } from "./faits";

export const COOKIE_TEMOIN = "comite_temoin";
export const DUREE_TEMOIN_S = 30;

export interface Annonce {
  code: CodeFait;
  reference?: string;
}

/** Annonce prouvée ; `cle` la distingue des autres à l’écran et ne prouve rien. */
export interface AnnonceProuvee extends Annonce {
  cle: string;
}

interface Temoin extends Annonce {
  acteur: string;
  expiration: number;
}

// L’action et la page peuvent charger deux copies de ce module : le registre est partagé.
const partage = globalThis as unknown as { temoinsComite?: Map<string, Temoin> };
const temoins = (partage.temoinsComite ??= new Map<string, Temoin>());

/** À appeler dans une action serveur, une fois l’opération réussie. */
export async function poserTemoin(acteur: string, { code, reference }: Annonce): Promise<void> {
  const maintenant = Date.now();
  for (const [jeton, { expiration }] of temoins) {
    if (expiration <= maintenant) temoins.delete(jeton);
  }
  const jeton = randomBytes(32).toString("base64url");
  temoins.set(jeton, {
    code,
    reference,
    acteur,
    expiration: maintenant + DUREE_TEMOIN_S * 1000,
  });
  (await cookies()).set(COOKIE_TEMOIN, jeton, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: DUREE_TEMOIN_S,
  });
}

/**
 * Annonce à afficher à ce compte, ou `null`. Usage unique : le témoin est retiré du registre dès
 * qu’il est présenté. Un rendu ne peut pas effacer le cookie : resté seul, il ne vaut plus rien.
 */
export async function consommerTemoin(acteur: string): Promise<AnnonceProuvee | null> {
  const jeton = (await cookies()).get(COOKIE_TEMOIN)?.value;
  if (!jeton) return null;
  // Page chargée d’avance par le navigateur : personne ne la lit encore.
  if ((await headers()).get("sec-purpose")?.includes("prefetch")) return null;

  const temoin = temoins.get(jeton);
  temoins.delete(jeton);
  if (!temoin || temoin.acteur !== acteur || temoin.expiration <= Date.now()) return null;
  return { code: temoin.code, reference: temoin.reference, cle: randomUUID() };
}
