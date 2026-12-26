// Cookies de confort de l’espace du comité. Aucun ne donne accès à quoi que ce soit.
import { createHash } from "node:crypto";

import { cookies } from "next/headers";

import { COOKIES_A_OUBLIER } from "../cookiesAOublier";

const CHEMIN = "/admin";

const RAPPEL = "comite_rappel_mdp";
/** Appareil partagé : on retient au plus ce nombre de comptes. */
const COMPTES_RETENUS = 10;

function options(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: CHEMIN,
    maxAge,
  } as const;
}

/** Efface les recherches et filtres gardés par les écrans (liste : `../cookiesAOublier.ts`). */
export async function oublierRecherches(): Promise<void> {
  const magasin = await cookies();
  for (const nom of COOKIES_A_OUBLIER) magasin.set(nom, "", options(0));
}

/** Empreinte du compte : le cookie ne porte ni nom, ni adresse, ni identifiant. */
const empreinte = (acteur: string) =>
  createHash("sha256").update(`rappel:${acteur}`).digest("hex").slice(0, 16);

async function comptesMasques(): Promise<string[]> {
  return (await cookies()).get(RAPPEL)?.value.split(".").filter(Boolean) ?? [];
}

export async function rappelMasque(acteur: string): Promise<boolean> {
  return (await comptesMasques()).includes(empreinte(acteur));
}

/** Ne plus rappeler le changement de mot de passe à ce compte, sur cet appareil. */
export async function masquerRappelPour(acteur: string): Promise<void> {
  const marque = empreinte(acteur);
  const autres = (await comptesMasques()).filter((valeur) => valeur !== marque);
  const liste = [marque, ...autres].slice(0, COMPTES_RETENUS);
  (await cookies()).set(RAPPEL, liste.join("."), options(180 * 24 * 60 * 60));
}
