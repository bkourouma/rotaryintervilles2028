import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

export interface EntreeJournal {
  acteur: string;
  action: string;
  cible: string;
  details?: string;
}

/** Ajoute une ligne au journal d'audit ; `client` peut être une transaction. */
export async function journaliser(
  entree: EntreeJournal,
  client: Pick<Prisma.TransactionClient, "journalAudit"> = db,
): Promise<void> {
  const { acteur, action, cible, details } = entree;
  await client.journalAudit.create({ data: { acteur, action, cible, details } });
}
