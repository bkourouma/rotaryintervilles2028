"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer
// par `commeAdministrateur` ou, pour ce qui est ouvert à tous les membres, par
// `commeMembre`, qui vérifient la session avant toute lecture ou écriture.
import { identifiantSchema } from "@/server/admin/schemas";
import { commeAdministrateur, commeMembre, lire, rafraichir } from "@/server/auth/action";
import { ouvrirSession } from "@/server/auth/session";
import * as comptes from "@/server/comptes";
import type { Resultat } from "@/server/types";
import {
  changementMotDePasseSchema,
  creationCompteSchema,
  nouveauMotDePasseSchema,
} from "@/server/validation/comptes";
import type { RoleComite } from "@/server/validation/constantes";

/** Réservé aux administrateurs. */
export async function listerComptes(): Promise<Resultat<{ comptes: comptes.CompteVue[] }>> {
  return commeAdministrateur(async () => ({
    ok: true,
    comptes: await comptes.listerComptes(),
  }));
}

/** Réservé aux administrateurs. Sans `role`, le compte est MEMBRE. */
export async function creerCompte(
  entree: unknown,
): Promise<Resultat<{ id: string; role: RoleComite }>> {
  return commeAdministrateur(async ({ acteur }) => {
    const lu = lire(creationCompteSchema, entree);
    if (!lu.ok) return lu;
    return rafraichir({ ok: true, ...(await comptes.creerCompte(lu.valeur, acteur)) });
  });
}

/** Réservé aux administrateurs. */
export async function desactiverCompte(compteId: unknown): Promise<Resultat> {
  return commeAdministrateur(async ({ acteur }) => {
    const id = lire(identifiantSchema, compteId, "compteId");
    if (!id.ok) return id;
    await comptes.desactiverCompte(id.valeur, acteur);
    return rafraichir({ ok: true });
  });
}

/** Réservé aux administrateurs. */
export async function reactiverCompte(compteId: unknown): Promise<Resultat> {
  return commeAdministrateur(async ({ acteur }) => {
    const id = lire(identifiantSchema, compteId, "compteId");
    if (!id.ok) return id;
    await comptes.reactiverCompte(id.valeur, acteur);
    return rafraichir({ ok: true });
  });
}

/** Réservé aux administrateurs, pour le compte d'un autre. */
export async function reinitialiserMotDePasse(
  compteId: unknown,
  motDePasse: unknown,
): Promise<Resultat> {
  return commeAdministrateur(async ({ acteur }) => {
    const id = lire(identifiantSchema, compteId, "compteId");
    if (!id.ok) return id;
    const nouveau = lire(nouveauMotDePasseSchema, motDePasse, "motDePasse");
    if (!nouveau.ok) return nouveau;
    await comptes.reinitialiserMotDePasse(id.valeur, nouveau.valeur, acteur);
    return rafraichir({ ok: true });
  });
}

/** Ouvert à tout membre : la session en cours est conservée, les autres coupées. */
export async function changerMonMotDePasse(entree: unknown): Promise<Resultat> {
  return commeMembre(async ({ acteur }) => {
    const lu = lire(changementMotDePasseSchema, entree);
    if (!lu.ok) return lu;
    await ouvrirSession(await comptes.changerMotDePasse(acteur, lu.valeur));
    return { ok: true };
  });
}

/**
 * Ouvert à tout membre : nom de chaque compte par identifiant, pour afficher
 * l'auteur d'une décision (`validePar`, `acteur` du journal).
 */
export async function nomsDuComite(): Promise<Resultat<{ noms: Record<string, string> }>> {
  return commeMembre(async () => ({ ok: true, noms: await comptes.nomsDesComptes() }));
}
