// Saisies et affichage des jalons. Module pur.
import {
  PRECISIONS_ECHEANCE,
  STATUTS_JALON,
  type StatutActivite,
  type StatutJalon,
} from "@/server/projet/constantes";
import type { Erreurs } from "@/server/types";

import { accorder } from "../../format";

export const CHAMPS_JALON_CONSERVES = [
  "titre",
  "description",
  "commission",
  "precision",
  "jour",
  "mois",
  "periode",
] as const;

const lire = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

/** Les trois champs sont toujours envoyés (sans JavaScript) : seul celui de la précision compte. */
export function lireCalendrierJalon(formulaire: FormData) {
  const precision = lire(formulaire, "precision");
  if (precision === "SANS_DATE") return { precision, periode: lire(formulaire, "periode") };
  return { precision, echeance: lire(formulaire, precision === "MOIS" ? "mois" : "jour") };
}

export function lireSaisieJalon(formulaire: FormData) {
  return {
    titre: lire(formulaire, "titre"),
    description: lire(formulaire, "description"),
    commission: lire(formulaire, "commission"),
    calendrier: lireCalendrierJalon(formulaire),
  };
}

/** Sous quel champ du formulaire ranger un message du moteur ; `null` : bandeau. */
export function champDeLErreur(cle: string, precision: string): string | null {
  if (cle === "titre" || cle === "description" || cle === "commission") return cle;
  if (cle === "calendrier.echeance") return precision === "MOIS" ? "mois" : "jour";
  if (cle === "calendrier.periode") return "periode";
  if (cle === "calendrier" || cle === "calendrier.precision") return "precision";
  return null;
}

export function erreursDeChamp(erreurs: Erreurs | undefined, champ: string, precision: string) {
  const messages = Object.entries(erreurs ?? {}).flatMap(([cle, textes]) =>
    champDeLErreur(cle, precision) === champ ? textes : [],
  );
  return messages.length > 0 ? messages.join(" ") : undefined;
}

export function precisionConnue(valeur: string | undefined) {
  return PRECISIONS_ECHEANCE.find((p) => p === valeur) ?? "JOUR";
}

/** Statuts que l’on peut donner à un jalon : tous sauf l’actuel. */
export function autresStatutsJalon(actuel: StatutJalon): StatutJalon[] {
  return STATUTS_JALON.filter((s) => s !== actuel);
}

export interface ActiviteDeJalon {
  id: string;
  titre: string;
  statut: StatutActivite;
  jalonId: string | null;
}

export function grouperParJalon<T extends ActiviteDeJalon>(activites: readonly T[]) {
  const groupes = new Map<string, T[]>();
  for (const activite of activites) {
    if (!activite.jalonId) continue;
    const groupe = groupes.get(activite.jalonId);
    if (groupe) groupe.push(activite);
    else groupes.set(activite.jalonId, [activite]);
  }
  return groupes;
}

/** « 3 activités rattachées, dont 1 que votre compte ne voit pas ». */
export function texteRattachees(total: number, visibles: number): string {
  if (total === 0) return "Aucune activité rattachée.";
  const cachees = Math.max(total - visibles, 0);
  const debut = accorder(total, "activité rattachée", "activités rattachées");
  return cachees > 0 ? `${debut}, dont ${cachees} que votre compte ne voit pas.` : `${debut}.`;
}
