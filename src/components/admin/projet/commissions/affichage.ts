// Logique d’affichage des commissions et des habilitations. Module pur.
import type { CommissionVue, CompteProjet } from "@/server/projet/appartenances";

import { listerNoms } from "../socle/formats";

/** Ligne des responsables d’une carte ; `null` : membres invisibles pour ce compte. */
export function texteResponsables(membres: CommissionVue["membres"]): string {
  if (!membres) return "Membres visibles de la commission et des administrateurs.";
  const noms = membres.filter((m) => m.role === "RESPONSABLE").map((m) => m.nom);
  if (noms.length === 0) return "Aucun responsable désigné.";
  return `${noms.length > 1 ? "Responsables" : "Responsable"}\u00A0: ${listerNoms(noms)}`;
}

/**
 * La seule phrase d’une commission sans responsable, membre ni activité ; `null` sinon. Membres
 * invisibles (`null`) : on ne dit rien d’eux.
 */
export function texteCommissionVide(
  membres: CommissionVue["membres"],
  activites: number,
): string | null {
  if (activites > 0) return null;
  if (!membres) return "Aucune activité.";
  return membres.length === 0 ? "Aucun responsable, aucun membre, aucune activité." : null;
}

/** Comptes en service qui n’appartiennent pas encore à la commission. */
export function comptesAjoutables(
  comptes: readonly CompteProjet[],
  commission: string,
): CompteProjet[] {
  return comptes.filter(
    (c) => c.actif && !c.appartenances.some((a) => a.commission === commission),
  );
}

/** Habilités (même désactivés, pour pouvoir retirer) et comptes à qui l’on peut accorder. */
export function partagerTresorerie(comptes: readonly CompteProjet[]) {
  return {
    habilites: comptes.filter((c) => c.tresorerie),
    accordables: comptes.filter((c) => c.actif && !c.tresorerie),
  };
}

/** Une dépense ne se valide que si deux comptes au moins peuvent approuver. */
export function nombreApprobateurs(comptes: readonly CompteProjet[]): number {
  return comptes.filter((c) => c.actif && (c.tresorerie || c.role === "ADMINISTRATEUR")).length;
}
