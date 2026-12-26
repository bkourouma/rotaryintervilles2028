// Approbations d'une dépense (demande, annulation) et seuil de la seconde approbation.
// L'approbation elle-même est dans `depenses.ts`, les règles dans `../droits`.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";

import {
  CHAMPS_DROITS_DEPENSE,
  exiger,
  peutReglerSeuilApprobation,
  peutValiderDepense,
  peutVoirSeuilApprobation,
  type Profil,
} from "../droits";
import { notifier } from "../notifier";
import { listerProfils } from "../profil";
import { modificateursDe } from "./modifications";

type Tx = Prisma.TransactionClient;

const ID_REGLAGE = "budget";

/** `null` : aucun seuil défini. Dans une transaction, passer `tx`. */
export async function lireSeuil(client: Pick<Tx, "reglageBudget"> = db): Promise<number | null> {
  const reglage = await client.reglageBudget.findUnique({
    where: { id: ID_REGLAGE },
    select: { seuilSecondeApprobationFcfa: true },
  });
  return reglage?.seuilSecondeApprobationFcfa ?? null;
}

export async function consulterSeuil(profil: Profil) {
  exiger(peutVoirSeuilApprobation(profil));
  return {
    seuilFcfa: await lireSeuil(),
    droits: { regler: peutReglerSeuilApprobation(profil) },
  };
}

/** Ne valide ni n'invalide aucune dépense. */
export async function reglerSeuil(
  profil: Profil,
  seuilFcfa: number | null,
): Promise<{ seuilFcfa: number | null }> {
  exiger(peutReglerSeuilApprobation(profil));
  return db.$transaction(async (tx) => {
    const avant = await lireSeuil(tx);
    const data = { seuilSecondeApprobationFcfa: seuilFcfa, modifieParId: profil.id };
    await tx.reglageBudget.upsert({
      where: { id: ID_REGLAGE },
      create: { id: ID_REGLAGE, ...data },
      update: data,
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "SEUIL_APPROBATION_MODIFIE",
        cible: ID_REGLAGE,
        // Le seuil n'est pas un montant du budget : ses valeurs restent traçables.
        details: `avant\u00A0: ${avant ?? "aucun"}\u00A0; après\u00A0: ${seuilFcfa ?? "aucun"}`,
      },
      tx,
    );
    return { seuilFcfa };
  });
}

/** Prévient les comptes qui peuvent donner la prochaine approbation. */
export async function notifierApprobateurs(
  tx: Tx,
  depenseId: string,
  acteurId: string,
  secondeApres?: string,
): Promise<void> {
  const depense = await tx.depense.findUniqueOrThrow({
    where: { id: depenseId },
    select: CHAMPS_DROITS_DEPENSE,
  });
  const seuil = await lireSeuil(tx);
  const modificateurs = await modificateursDe(depenseId, tx);
  const approbateurs = (await listerProfils({ client: tx })).filter(
    (compte) => !modificateurs.has(compte.id) && peutValiderDepense(compte, depense, seuil),
  );
  await notifier(
    {
      type: "DEPENSE_A_VALIDER",
      depense: { id: depenseId },
      commission: depense.ligne.commission,
      secondeApres,
    },
    { destinataires: approbateurs.map(({ id }) => id), acteurId },
    tx,
  );
}

/**
 * À appeler après tout changement d'une dépense non validée ou de ses justificatifs : les
 * approbations en cours sont annulées, et les approbateurs à nouveau prévenus.
 */
export async function annulerApprobations(
  tx: Tx,
  depenseId: string,
  acteurId: string,
  commission: string,
): Promise<void> {
  const { count } = await tx.approbationDepense.updateMany({
    where: { depenseId, annuleeLe: null },
    data: { annuleeLe: new Date(), annuleeParId: acteurId },
  });
  if (count === 0) return;
  await journaliser(
    {
      acteur: acteurId,
      action: "DEPENSE_APPROBATIONS_ANNULEES",
      cible: depenseId,
      details: `commission\u00A0: ${commission}`,
    },
    tx,
  );
  await notifierApprobateurs(tx, depenseId, acteurId);
}
