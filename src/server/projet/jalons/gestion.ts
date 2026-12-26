// Jalons créés ou modifiés par le comité.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import type { StatutJalon } from "../constantes";
import { exiger, exigerVisible, peutGererJalon, peutVoirJalon } from "../droits";
import type { Profil } from "../profil";
import type { CreationJalon, ModificationJalon } from "../validation/jalons";

export const MESSAGES_JALON = {
  INTROUVABLE: "Jalon introuvable.",
  ACTIVITES_AUTRE_COMMISSION:
    "Des activités d’une autre commission sont rattachées à ce jalon\u00A0: détachez-les d’abord.",
  SUPPRESSION_FEUILLE_DE_ROUTE:
    "Un jalon de la feuille de route ne se supprime pas\u00A0: annulez-le.",
  SUPPRESSION_AVEC_ACTIVITES:
    "Des activités sont rattachées à ce jalon\u00A0: détachez-les ou annulez le jalon.",
} as const;

async function jalonGerable(tx: Prisma.TransactionClient, profil: Profil, id: string) {
  const jalon = exigerVisible(
    await tx.jalon.findUnique({ where: { id } }),
    () => peutVoirJalon(profil),
    MESSAGES_JALON.INTROUVABLE,
  );
  exiger(peutGererJalon(profil, jalon));
  return jalon;
}

export function creerJalon(
  { titre, description, commission, calendrier }: CreationJalon,
  profil: Profil,
): Promise<{ id: string }> {
  exiger(peutGererJalon(profil, { commission: commission ?? null }));
  return db.$transaction(async (tx) => {
    const { id } = await tx.jalon.create({
      data: { titre, description, commission, ...calendrier, auteurId: profil.id },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "JALON_CREE", cible: id }, tx);
    return { id };
  });
}

export function modifierJalon(
  { id, titre, description, commission, calendrier }: ModificationJalon,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await jalonGerable(tx, profil, id);
    if (commission !== undefined && commission !== avant.commission) {
      exiger(peutGererJalon(profil, { commission }));
      if (
        commission !== null &&
        (await tx.activite.count({ where: { jalonId: id, commission: { not: commission } } })) > 0
      ) {
        throw new ErreurMetier(MESSAGES_JALON.ACTIVITES_AUTRE_COMMISSION, "commission");
      }
    }
    await tx.jalon.update({
      where: { id },
      data: { titre, description, commission, ...calendrier },
    });
    await journaliser({ acteur: profil.id, action: "JALON_MODIFIE", cible: id }, tx);
    return { id };
  });
}

export function changerStatutJalon(
  { id, statut }: { id: string; statut: StatutJalon },
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await jalonGerable(tx, profil, id);
    if (statut === avant.statut) return { id };
    await tx.jalon.update({
      where: { id },
      data: { statut, atteintLe: statut === "ATTEINT" ? new Date() : null },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "JALON_STATUT_CHANGE",
        cible: id,
        details: `${avant.statut} → ${statut}`,
      },
      tx,
    );
    return { id };
  });
}

export function supprimerJalon(id: string, profil: Profil): Promise<object> {
  return db.$transaction(async (tx) => {
    const jalon = await jalonGerable(tx, profil, id);
    if (jalon.origine !== null) {
      throw new ErreurMetier(MESSAGES_JALON.SUPPRESSION_FEUILLE_DE_ROUTE);
    }
    if ((await tx.activite.count({ where: { jalonId: id } })) > 0) {
      throw new ErreurMetier(MESSAGES_JALON.SUPPRESSION_AVEC_ACTIVITES);
    }
    await tx.jalon.delete({ where: { id } });
    await journaliser({ acteur: profil.id, action: "JALON_SUPPRIME", cible: id }, tx);
    return {};
  });
}
