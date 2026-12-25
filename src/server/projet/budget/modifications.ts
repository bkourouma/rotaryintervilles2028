// `Depense.modifieeParId` ne garde que le DERNIER modificateur : le journal d'audit
// retrouve les précédents, qui ne doivent pas valider non plus.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

export const ACTION_DEPENSE_MODIFIEE = "DEPENSE_MODIFIEE";

/** Parmi `depenseIds`, les dépenses que ce compte a modifiées un jour. */
export async function depensesModifieesPar(
  compteId: string,
  depenseIds: string[],
  client: Pick<Prisma.TransactionClient, "journalAudit"> = db,
): Promise<Set<string>> {
  const traces = await client.journalAudit.findMany({
    where: { acteur: compteId, action: ACTION_DEPENSE_MODIFIEE, cible: { in: depenseIds } },
    select: { cible: true },
  });
  return new Set(traces.map(({ cible }) => cible));
}

/** Les comptes qui ont un jour modifié la dépense. */
export async function modificateursDe(
  depenseId: string,
  client: Pick<Prisma.TransactionClient, "journalAudit">,
): Promise<Set<string>> {
  const traces = await client.journalAudit.findMany({
    where: { action: ACTION_DEPENSE_MODIFIEE, cible: depenseId },
    select: { acteur: true },
  });
  return new Set(traces.map(({ acteur }) => acteur));
}
