import { cookies } from "next/headers";

import { lireConfiguration } from "./configuration";
import {
  DUREES_MS,
  signerJeton,
  verifierJeton,
  type Jeton,
  type Porteur,
  type UsageJeton,
} from "./jetons";
import { revoquerSession, sessionRevoquee } from "./revocations";

const enProduction = () => process.env.NODE_ENV === "production";

/**
 * Le préfixe `__Host-` interdit à un sous-domaine d'imposer son cookie, mais il
 * exige `Secure` : il est donc réservé à la production.
 */
export function nomCookie(usage: UsageJeton): string {
  return `${enProduction() ? "__Host-" : ""}comite_${usage}`;
}

/**
 * SameSite=Strict : l'espace du comité n'est visé par aucun lien externe, donc
 * aucune requête venue d'un autre site n'a besoin de porter la session.
 */
function options(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: enProduction(),
    path: "/",
    maxAge,
  } as const;
}

async function lireJeton(usage: UsageJeton): Promise<Jeton | null> {
  // Les cookies sont lus avant la configuration : sans cet appel, une page
  // construite sans secrets serait figée au build dans l'état « déconnecté ».
  const jeton = (await cookies()).get(nomCookie(usage))?.value;
  const configuration = lireConfiguration();
  return configuration.valide ? verifierJeton(usage, jeton, configuration.cle) : null;
}

/** Vrai si le jeton a été émis pour ce compte, dont les accès n'ont pas changé depuis. */
export function correspond(porteur: Porteur, compte: Porteur): boolean {
  return porteur.id === compte.id && porteur.versionSession === compte.versionSession;
}

/**
 * Porteur annoncé par un cookie authentique, dont la session n'a pas été fermée.
 * N'accorde RIEN à lui seul : passer par `garde.ts`, qui confronte le jeton au
 * compte en base.
 */
export async function porteurDeSession(): Promise<Porteur | null> {
  const jeton = await lireJeton("session");
  if (!jeton || (await sessionRevoquee(jeton.id))) return null;
  return jeton.porteur;
}

/**
 * Identifiant de l'appareil s'il s'est déjà connecté à CE compte, sinon `null`.
 * Lié au compte : un membre ne peut pas s'en servir pour essayer des mots de
 * passe sur le compte d'un autre.
 */
export async function appareilConnu(compte: Porteur | null): Promise<string | null> {
  const jeton = await lireJeton("appareil");
  return jeton && compte && correspond(jeton.porteur, compte) ? jeton.id : null;
}

/** Ouvre la session du compte et marque l'appareil comme connu de lui. */
export async function ouvrirSession(compte: Porteur): Promise<void> {
  const configuration = lireConfiguration();
  if (!configuration.valide) throw new Error(configuration.motif);
  const magasin = await cookies();
  for (const usage of ["session", "appareil"] as const) {
    magasin.set(
      nomCookie(usage),
      signerJeton(usage, compte, configuration.cle),
      options(DUREES_MS[usage] / 1000),
    );
  }
}

/**
 * Ferme la session en cours, et elle seule : le cookie est effacé et le jeton révoqué,
 * si bien qu'une copie n'est plus acceptée. Les autres sessions du compte restent
 * ouvertes. L'appareil reste connu, ce qui ne donne aucun accès.
 *
 * Ne lève pas si la base refuse la révocation : le cookie est effacé dans tous les cas,
 * mais une copie du jeton resterait valable jusqu'à son expiration. C'est signalé sur la
 * console ; changer ou réinitialiser le mot de passe coupe alors toutes les sessions.
 */
export async function fermerSession(): Promise<void> {
  const jeton = await lireJeton("session");
  // Pas de `delete()` : il omet `Secure`, et le navigateur ignorerait alors
  // l'effacement d'un cookie `__Host-`.
  (await cookies()).set(nomCookie("session"), "", options(0));
  if (!jeton) return;
  try {
    await revoquerSession(jeton.id);
  } catch (erreur) {
    // Ni message ni pile : une erreur Prisma peut reprendre l'identifiant du jeton.
    console.error(
      `Session du comité fermée sans être révoquée : ${erreur instanceof Error ? erreur.name : typeof erreur}`,
    );
  }
}
