import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import type { RoleComite } from "@/server/validation/constantes";

import { correspond, porteurDeSession } from "./session";

export const RESERVE_ADMINISTRATEUR =
  "Cette opération est réservée aux administrateurs du comité.";

export interface CompteConnecte {
  /** Identifiant du compte, à porter dans le journal d'audit. */
  acteur: string;
  role: RoleComite;
  nom: string;
}

/**
 * Compte de la session en cours, ou `null`. Relu en base à chaque appel : un
 * compte désactivé, un mot de passe changé ou une session fermée coupe l'accès
 * aussitôt, et le rôle est toujours celui du moment.
 */
export async function compteConnecte(): Promise<CompteConnecte | null> {
  const porteur = await porteurDeSession();
  if (!porteur) return null;
  const compte = await db.compteComite.findUnique({
    where: { id: porteur.id },
    select: { id: true, nom: true, role: true, actif: true, versionSession: true },
  });
  if (!compte?.actif || !correspond(porteur, compte)) return null;
  return { acteur: compte.id, role: compte.role, nom: compte.nom };
}

export async function estAdminConnecte(): Promise<boolean> {
  return (await compteConnecte()) !== null;
}

/**
 * À appeler au début de chaque action, route et page réservées au comité.
 * Tout membre connecté passe, quel que soit son rôle.
 */
export async function requireAdmin(): Promise<CompteConnecte> {
  const compte = await compteConnecte();
  if (!compte) throw new AccesRefuseError();
  return compte;
}

/** Comme `requireAdmin`, pour les opérations du seul rôle ADMINISTRATEUR. */
export async function requireAdministrateur(): Promise<CompteConnecte> {
  const compte = await requireAdmin();
  if (compte.role !== "ADMINISTRATEUR") throw new AccesRefuseError(RESERVE_ADMINISTRATEUR);
  return compte;
}
