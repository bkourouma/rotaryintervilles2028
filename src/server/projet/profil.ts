// Profil d'un compte pour le module des droits, relu en base à chaque appel : une
// appartenance retirée ou une habilitation coupée prend effet aussitôt.
import type { Prisma } from "@/generated/prisma/client";
import { compteConnecte } from "@/server/auth/garde";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";

import type { Profil } from "./droits";

export type { Profil } from "./droits";

// Ni adresse e-mail, ni empreinte, ni sel.
const CHAMPS_PROFIL = {
  id: true,
  nom: true,
  role: true,
  actif: true,
  tresorerie: true,
  sponsoring: true,
  communication: true,
  appartenances: { select: { commission: true, role: true }, orderBy: { commission: "asc" } },
} satisfies Prisma.CompteComiteSelect;

/** `db`, ou `tx` : `db` est refusé à l'intérieur d'une transaction. */
type Client = Pick<Prisma.TransactionClient, "compteComite">;

/** Profil d'un compte, désactivé ou non, ou `null` s'il n'existe pas. */
export function chargerProfil(id: string, client: Client = db): Promise<Profil | null> {
  return client.compteComite.findUnique({ where: { id }, select: CHAMPS_PROFIL });
}

/**
 * Profils des comptes ACTIFS, par nom : tous, ou ceux de `ids`. Sert à choisir des
 * destinataires ou à contrôler des comptes cibles avec les règles de `droits.ts` :
 *
 *   (await listerProfils({ client: tx })).filter((p) => peutValiderDepense(p, depense, seuilFcfa))
 */
export function listerProfils({
  ids,
  client = db,
}: { ids?: string[]; client?: Client } = {}): Promise<Profil[]> {
  return client.compteComite.findMany({
    where: { actif: true, ...(ids && { id: { in: ids } }) },
    orderBy: [{ nom: "asc" }, { id: "asc" }],
    select: CHAMPS_PROFIL,
  });
}

/** Profil de la session en cours, ou `null`. Pour les pages et les routes. */
export async function profilConnecte(): Promise<Profil | null> {
  const compte = await compteConnecte();
  const profil = compte && (await chargerProfil(compte.acteur));
  return profil?.actif ? profil : null;
}

/** Comme `profilConnecte`, mais lève `AccesRefuseError` sans session valide. */
export async function exigerProfil(): Promise<Profil> {
  const profil = await profilConnecte();
  if (!profil) throw new AccesRefuseError();
  return profil;
}
