// Relecture de l'entreprise visée par une écriture du suivi (engagement, échange,
// contrepartie). À appeler après le contrôle des droits.
import type { Prisma } from "@/generated/prisma/client";
import { ErreurMetier } from "@/server/inscriptions/executer";

export const ENTREPRISE_INTROUVABLE = "Entreprise introuvable.";

export async function entrepriseExistante(
  client: Pick<Prisma.TransactionClient, "entreprise">,
  id: string,
) {
  const entreprise = await client.entreprise.findUnique({
    where: { id },
    select: { id: true, porteurId: true },
  });
  if (!entreprise) throw new ErreurMetier(ENTREPRISE_INTROUVABLE, "entrepriseId");
  return entreprise;
}
