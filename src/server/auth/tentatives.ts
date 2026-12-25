import { randomUUID } from "node:crypto";

import { db } from "@/server/db";

export const FENETRE_MS = 15 * 60 * 1000;

// Délimite les lignes de l'espace du comité, seules concernées par la purge.
const PREFIXE = "comite:";

export interface Quota {
  cle: string;
  maximum: number;
}

export type Reservation =
  | { accordee: true; liberer: () => Promise<void> }
  | { accordee: false; cle: string };

/** Annule la transaction : un refus ne laisse aucune ligne. */
class QuotaEpuise extends Error {
  constructor(readonly cle: string) {
    super("Quota épuisé.");
  }
}

/**
 * Réserve une tentative sur chaque quota, ou refuse si l'un d'eux est épuisé.
 *
 * La transaction commence par une écriture, qui verrouille la base : les
 * réservations se suivent une à une, même entre plusieurs processus, et le
 * maximum est exact. Un refus est annulé en entier avant d'être visible : il
 * n'allonge pas le blocage, ne fait pas grossir la table, et une rafale de
 * requêtes refusées n'occupe jamais un quota partagé avec d'autres.
 */
export async function reserverTentative(quotas: Quota[]): Promise<Reservation> {
  const maintenant = new Date();
  const debut = new Date(maintenant.getTime() - FENETRE_MS);
  const lignes = quotas.map(({ cle }) => ({
    id: randomUUID(),
    cle: PREFIXE + cle,
    createdAt: maintenant,
  }));

  try {
    await db.$transaction(
      async (tx) => {
        await tx.tentativeConnexion.deleteMany({
          where: { cle: { startsWith: PREFIXE }, createdAt: { lte: debut } },
        });
        await tx.tentativeConnexion.createMany({ data: lignes });
        for (const { cle, maximum } of quotas) {
          const nombre = await tx.tentativeConnexion.count({
            where: { cle: PREFIXE + cle, createdAt: { gt: debut } },
          });
          if (nombre > maximum) throw new QuotaEpuise(cle);
        }
      },
      { maxWait: 5_000 },
    );
  } catch (erreur) {
    if (erreur instanceof QuotaEpuise) return { accordee: false, cle: erreur.cle };
    throw erreur;
  }

  return {
    accordee: true,
    liberer: async () => {
      await db.tentativeConnexion.deleteMany({
        where: { id: { in: lignes.map(({ id }) => id) } },
      });
    },
  };
}
