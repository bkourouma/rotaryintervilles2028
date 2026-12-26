// Lignes prévisionnelles. Le journal ne reçoit ni montant ni libellé.
import type { Prisma } from "@/generated/prisma/client";
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import type { z } from "zod";

import { exiger, peutGererLigneBudget, type Profil } from "../droits";
import type {
  creationLigneBudgetSchema,
  modificationLigneBudgetSchema,
} from "../validation/budget";

export const LIGNE_INTROUVABLE = "Ligne de budget introuvable.";
const DOUBLON = "Une ligne porte déjà ce libellé dans cette commission.";

/** Clé d'unicité d'un libellé dans sa commission : ni casse ni accents. */
export const cleLibelle = normaliser;

async function exigerLibelleLibre(
  tx: Prisma.TransactionClient,
  commission: string,
  libelle: string,
  saufId?: string,
): Promise<void> {
  const lignes = await tx.ligneBudget.findMany({
    where: { commission, ...(saufId && { id: { not: saufId } }) },
    select: { libelle: true },
  });
  if (lignes.some((ligne) => cleLibelle(ligne.libelle) === cleLibelle(libelle))) {
    throw new ErreurMetier(DOUBLON, "libelle");
  }
}

async function relire(tx: Prisma.TransactionClient, profil: Profil, ligneId: string) {
  const ligne = await tx.ligneBudget.findUnique({
    where: { id: ligneId },
    select: { commission: true, libelle: true, _count: { select: { depenses: true } } },
  });
  if (!ligne) throw new ErreurMetier(LIGNE_INTROUVABLE, "ligneId");
  exiger(peutGererLigneBudget(profil, ligne.commission));
  return ligne;
}

export async function creerLigne(
  profil: Profil,
  donnees: z.output<typeof creationLigneBudgetSchema>,
): Promise<{ id: string }> {
  exiger(peutGererLigneBudget(profil, donnees.commission));
  return db.$transaction(async (tx) => {
    await exigerLibelleLibre(tx, donnees.commission, donnees.libelle);
    const { id } = await tx.ligneBudget.create({
      data: { ...donnees, auteurId: profil.id },
      select: { id: true },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "LIGNE_BUDGET_CREEE",
        cible: id,
        details: `commission\u00A0: ${donnees.commission}`,
      },
      tx,
    );
    return { id };
  });
}

export async function modifierLigne(
  profil: Profil,
  { ligneId, ...champs }: z.output<typeof modificationLigneBudgetSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const ligne = await relire(tx, profil, ligneId);
    if (champs.libelle !== undefined) {
      await exigerLibelleLibre(tx, ligne.commission, champs.libelle, ligneId);
    }
    await tx.ligneBudget.update({ where: { id: ligneId }, data: champs });
    await journaliser(
      {
        acteur: profil.id,
        action: "LIGNE_BUDGET_MODIFIEE",
        cible: ligneId,
        details: `commission\u00A0: ${ligne.commission}`,
      },
      tx,
    );
    return { id: ligneId };
  });
}

export async function supprimerLigne(profil: Profil, ligneId: string): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const ligne = await relire(tx, profil, ligneId);
    if (ligne._count.depenses > 0) {
      throw new ErreurMetier("Cette ligne a des dépenses\u00A0: elle ne peut pas être supprimée.");
    }
    await tx.ligneBudget.delete({ where: { id: ligneId } });
    await journaliser(
      {
        acteur: profil.id,
        action: "LIGNE_BUDGET_SUPPRIMEE",
        cible: ligneId,
        details: `commission\u00A0: ${ligne.commission}`,
      },
      tx,
    );
    return { id: ligneId };
  });
}
