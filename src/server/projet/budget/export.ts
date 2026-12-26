// Export CSV des lignes prévisionnelles et de leur synthèse.
import { composerCsv } from "@/server/admin/csv";

import { commissionsBudgetVisibles, type Profil } from "../droits";
import type { CommissionId } from "../referentiel";
import { budgetDesCommissions } from "./lectures";

const ENTETES = [
  "Commission",
  "Ligne",
  "Prévu (FCFA)",
  "Engagé (FCFA)",
  "Payé (FCFA)",
  "Reste (FCFA)",
  "En attente de validation (FCFA)",
  "Annulé, hors totaux (FCFA)",
];

export async function exporterBudget(
  profil: Profil,
  commission?: CommissionId,
): Promise<{ contenu: string; lignes: number }> {
  const budgets = await budgetDesCommissions(
    profil,
    commission ? [commission] : commissionsBudgetVisibles(profil),
  );
  const lignes = budgets.flatMap((budget) =>
    budget.lignes.map((l) => [
      budget.nom,
      l.libelle,
      l.prevuFcfa,
      l.engageFcfa,
      l.payeFcfa,
      l.resteFcfa,
      l.enAttenteValidationFcfa,
      l.annuleFcfa,
    ]),
  );
  return { contenu: composerCsv(ENTETES, lignes), lignes: lignes.length };
}
