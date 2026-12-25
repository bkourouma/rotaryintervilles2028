// Garde des pages du comité. À appeler dans CHAQUE page avant toute lecture : la mise en page
// ne se recalcule pas d’une page à l’autre et ne protège donc rien à elle seule.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { compteConnecte, type CompteConnecte } from "@/server/auth/garde";
import { nomCookie } from "@/server/auth/session";
import { AccesRefuseError } from "@/server/erreurs";
import type { Resultat } from "@/server/types";

import { CONNEXION, CONNEXION_EXPIREE } from "./url";

/** Compte de la session, relu en base une seule fois par requête. */
const lireCompte = cache(compteConnecte);

/** Compte connecté ; sans session valable, renvoie vers la connexion. */
export async function exigerCompte(): Promise<CompteConnecte> {
  const compte = await lireCompte();
  if (compte) return compte;
  const cookiePresent = Boolean((await cookies()).get(nomCookie("session"))?.value);
  redirect(cookiePresent ? CONNEXION_EXPIREE : CONNEXION);
}

export function estAdministrateur({ role }: Pick<CompteConnecte, "role">): boolean {
  return role === "ADMINISTRATEUR";
}

const SANS_SESSION = new AccesRefuseError().message;

/** Vrai si le moteur a refusé faute de session (et non faute de droits). */
export function sessionRefusee(resultat: Resultat): boolean {
  return !resultat.ok && resultat.erreurs._global?.includes(SANS_SESSION) === true;
}

/**
 * Données d’une lecture du moteur. Session coupée entre-temps : vers la connexion ; autre
 * échec : l’écran d’erreur de l’espace.
 */
export function exigerResultat<T extends object>(resultat: Resultat<T>): { ok: true } & T {
  if (resultat.ok) return resultat;
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
  throw new Error(`Lecture refusée : ${Object.keys(resultat.erreurs).join(", ")}`);
}
