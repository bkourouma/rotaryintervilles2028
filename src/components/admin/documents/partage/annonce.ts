// Annonce du résultat d’une action des écrans Documents et Finances. Même principe que
// `components/admin/temoin.ts`, dont la liste de faits est fermée : ici le texte entier reste
// en mémoire du serveur, et le cookie ne porte qu’un jeton tiré au sort, à usage unique.
// À n’appeler qu’avec des textes écrits par le serveur.
import { randomBytes, randomUUID } from "node:crypto";

import { cookies, headers } from "next/headers";

export const COOKIE_ANNONCE = "comite_annonce_lot";
const DUREE_S = 30;

export interface Annonce {
  type: "succes" | "information" | "erreur";
  titre: string;
  detail: string;
}

export interface AnnonceProuvee extends Annonce {
  cle: string;
}

interface Enregistree extends Annonce {
  acteur: string;
  expiration: number;
}

const partage = globalThis as unknown as { annoncesLot?: Map<string, Enregistree> };
const annonces = (partage.annoncesLot ??= new Map<string, Enregistree>());

/** Dans une action serveur ou une route, une fois l’opération faite (ou refusée). */
export async function poserAnnonce(acteur: string, annonce: Annonce): Promise<void> {
  const maintenant = Date.now();
  for (const [jeton, { expiration }] of annonces) {
    if (expiration <= maintenant) annonces.delete(jeton);
  }
  const jeton = randomBytes(32).toString("base64url");
  annonces.set(jeton, { ...annonce, acteur, expiration: maintenant + DUREE_S * 1000 });
  (await cookies()).set(COOKIE_ANNONCE, jeton, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: DUREE_S,
  });
}

export async function consommerAnnonce(acteur: string): Promise<AnnonceProuvee | null> {
  const jeton = (await cookies()).get(COOKIE_ANNONCE)?.value;
  if (!jeton) return null;
  if ((await headers()).get("sec-purpose")?.includes("prefetch")) return null;

  const lue = annonces.get(jeton);
  annonces.delete(jeton);
  if (!lue || lue.acteur !== acteur || lue.expiration <= Date.now()) return null;
  const { type, titre, detail } = lue;
  return { type, titre, detail, cle: randomUUID() };
}
