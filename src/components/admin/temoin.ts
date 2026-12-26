// Témoin d’une action traitée : seule preuve admise pour annoncer un résultat. Une adresse se
// fabrique, pas lui. Le cookie ne porte qu’un jeton tiré au sort ; le résultat, sa référence et
// le compte restent en mémoire du serveur, où la première lecture consomme le témoin.
// Serveur unique (hypothèse de déploiement) : un jeton inconnu n’annonce rien.
import { randomBytes, randomUUID } from "node:crypto";

import { cookies, headers } from "next/headers";

import type { FaitDeclare } from "./faits";
import { lireReference } from "./url";

export const COOKIE_TEMOIN = "comite_temoin";
export const DUREE_TEMOIN_S = 30;
/** Bornes du registre : témoins en attente pour tout l’espace, et pour un même compte. */
export const MAX_TEMOINS = 500;
export const MAX_TEMOINS_PAR_COMPTE = 5;

interface Annonce {
  fait: FaitDeclare;
  /** Inscription concernée, montrée en lien devant le texte. */
  reference?: string;
}

/** Annonce prouvée ; `cle` la distingue des autres à l’écran et ne prouve rien. */
interface AnnonceProuvee extends Annonce {
  cle: string;
}

interface Temoin extends Annonce {
  acteur: string;
  expiration: number;
}

// L’action et la page peuvent charger deux copies de ce module : le registre est partagé.
const partage = globalThis as unknown as { temoinsComite?: Map<string, Temoin> };
const temoins = (partage.temoinsComite ??= new Map<string, Temoin>());

/**
 * Retire les témoins expirés, puis fait une place à ce compte. Au-delà de sa part, un compte
 * perd son propre témoin le plus ancien : seul, il n’évince donc jamais ceux des autres. Si le
 * registre est plein malgré tout, le plus ancien de tous cède. Un témoin évincé ne coûte que
 * son annonce : l’action, elle, reste faite.
 */
function faireUnePlace(acteur: string, maintenant: number): void {
  // Une `Map` se parcourt dans l’ordre d’ajout : du plus ancien au plus récent.
  const siens: string[] = [];
  for (const [jeton, temoin] of temoins) {
    if (temoin.expiration <= maintenant) temoins.delete(jeton);
    else if (temoin.acteur === acteur) siens.push(jeton);
  }
  if (siens.length >= MAX_TEMOINS_PAR_COMPTE) {
    temoins.delete(siens[0]);
  } else if (temoins.size >= MAX_TEMOINS) {
    const [plusAncien] = temoins.keys();
    temoins.delete(plusAncien);
  }
}

/**
 * Autorise la prochaine page de ce compte à annoncer `fait`. À appeler dans une action serveur
 * ou une route, une fois l’opération faite (ou refusée, pour un fait de type `erreur`). Une
 * `reference` d’inscription mal formée est ignorée.
 */
export async function poserTemoin(
  acteur: string,
  fait: FaitDeclare,
  reference?: unknown,
): Promise<void> {
  const maintenant = Date.now();
  faireUnePlace(acteur, maintenant);
  const jeton = randomBytes(32).toString("base64url");
  temoins.set(jeton, {
    fait,
    reference: lireReference(reference),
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
  return { fait: temoin.fait, reference: temoin.reference, cle: randomUUID() };
}
