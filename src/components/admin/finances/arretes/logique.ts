// Logique d’affichage des arrêtés et des réglages du budget. Module pur.
import { formatDateHeure } from "@/components/admin/format";
import type { ResumeArrete } from "@/server/budget/arretes";
import type { ParametresBudget } from "@/server/budget/parametres";

import { formatJour } from "../rapports/presentation";

export const titreArrete = ({ date }: Pick<ResumeArrete, "date">) =>
  `Comptes arrêtés au ${formatJour(date)}`;

export const auteurArrete = ({ le, creePar }: Pick<ResumeArrete, "le" | "creePar">) =>
  `Arrêté le ${formatDateHeure(le)} par ${creePar.nom}.`;

/** Saisies à préremplir : un champ vide efface la date, il faut donc montrer l’existante. */
export function valeursExercice({ dateDebut, dateFin }: ParametresBudget["exercice"]) {
  return { dateDebut: dateDebut ?? "", dateFin: dateFin ?? "" };
}

/** Valeur fermée du champ caché : tout autre texte ne change rien. */
export function lireActivation(valeur: unknown): boolean | undefined {
  if (valeur === "oui") return true;
  if (valeur === "non") return false;
  return undefined;
}
