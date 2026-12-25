// Sous-tâches d'une activité : chaque changement figure dans l'historique de l'activité.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import {
  CHAMPS_DROITS_ACTIVITE,
  exiger,
  exigerVisible,
  peutCocherSousTache,
  peutGererSousTaches,
  peutVoirActivite,
} from "../droits";
import type { Profil } from "../profil";
import { MAX_SOUS_TACHES } from "../validation/activites";

import { activiteVisible, historiser } from "./commun";

export const MESSAGES_SOUS_TACHE = {
  INTROUVABLE: "Sous-tâche introuvable.",
  TROP: `Une activité compte au plus ${MAX_SOUS_TACHES} sous-tâches.`,
  ORDRE_PERIME: "La liste des sous-tâches a changé. Actualisez la page puis recommencez.",
} as const;

async function sousTacheVisible(tx: Prisma.TransactionClient, profil: Profil, id: string) {
  const trouvee = await tx.sousTache.findUnique({
    where: { id },
    select: {
      activiteId: true,
      libelle: true,
      faite: true,
      activite: { select: CHAMPS_DROITS_ACTIVITE },
    },
  });
  return exigerVisible(
    trouvee,
    (s) => peutVoirActivite(profil, s.activite),
    MESSAGES_SOUS_TACHE.INTROUVABLE,
  );
}

async function tracer(
  tx: Prisma.TransactionClient,
  activiteId: string,
  acteur: string,
  action: string,
  avant: string | null,
  apres: string | null,
): Promise<void> {
  await historiser(tx, activiteId, acteur, [{ champ: "sousTaches", avant, apres }]);
  await journaliser({ acteur, action, cible: activiteId }, tx);
}

export function ajouterSousTache(
  { activiteId, libelle }: { activiteId: string; libelle: string },
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    exiger(peutGererSousTaches(profil, await activiteVisible(tx, profil, activiteId)));
    const { _count, _max } = await tx.sousTache.aggregate({
      where: { activiteId },
      _count: true,
      _max: { ordre: true },
    });
    if (_count >= MAX_SOUS_TACHES) {
      throw new ErreurMetier(MESSAGES_SOUS_TACHE.TROP, "libelle");
    }
    const { id } = await tx.sousTache.create({
      data: { activiteId, libelle, ordre: (_max.ordre ?? 0) + 1 },
      select: { id: true },
    });
    await tracer(tx, activiteId, profil.id, "SOUS_TACHE_AJOUTEE", null, libelle);
    return { id };
  });
}

export function renommerSousTache(
  { id, libelle }: { id: string; libelle: string },
  profil: Profil,
): Promise<object> {
  return db.$transaction(async (tx) => {
    const avant = await sousTacheVisible(tx, profil, id);
    exiger(peutGererSousTaches(profil, avant.activite));
    if (libelle === avant.libelle) return {};
    await tx.sousTache.update({ where: { id }, data: { libelle } });
    await tracer(tx, avant.activiteId, profil.id, "SOUS_TACHE_RENOMMEE", avant.libelle, libelle);
    return {};
  });
}

export function cocherSousTache(
  { id, faite }: { id: string; faite: boolean },
  profil: Profil,
): Promise<object> {
  return db.$transaction(async (tx) => {
    const avant = await sousTacheVisible(tx, profil, id);
    exiger(peutCocherSousTache(profil, avant.activite));
    if (faite === avant.faite) return {};
    await tx.sousTache.update({
      where: { id },
      data: {
        faite,
        faiteLe: faite ? new Date() : null,
        faiteParId: faite ? profil.id : null,
      },
    });
    const etat = (valeur: boolean) => `${valeur ? "Faite" : "À faire"} : ${avant.libelle}`;
    await tracer(
      tx,
      avant.activiteId,
      profil.id,
      faite ? "SOUS_TACHE_COCHEE" : "SOUS_TACHE_DECOCHEE",
      etat(avant.faite),
      etat(faite),
    );
    return {};
  });
}

export function ordonnerSousTaches(
  { activiteId, sousTacheIds }: { activiteId: string; sousTacheIds: string[] },
  profil: Profil,
): Promise<object> {
  return db.$transaction(async (tx) => {
    exiger(peutGererSousTaches(profil, await activiteVisible(tx, profil, activiteId)));
    const actuelles = await tx.sousTache.findMany({
      where: { activiteId },
      orderBy: [{ ordre: "asc" }, { id: "asc" }],
      select: { id: true, libelle: true },
    });
    const parId = new Map(actuelles.map((s) => [s.id, s.libelle]));
    if (sousTacheIds.length !== parId.size || !sousTacheIds.every((id) => parId.has(id))) {
      throw new ErreurMetier(MESSAGES_SOUS_TACHE.ORDRE_PERIME, "sousTacheIds");
    }
    if (actuelles.every(({ id }, rang) => sousTacheIds[rang] === id)) return {};
    for (const [rang, id] of sousTacheIds.entries()) {
      await tx.sousTache.update({ where: { id }, data: { ordre: rang + 1 } });
    }
    await tracer(
      tx,
      activiteId,
      profil.id,
      "SOUS_TACHES_ORDONNEES",
      actuelles.map(({ libelle }) => libelle).join(" ; "),
      sousTacheIds.map((id) => parId.get(id)).join(" ; "),
    );
    return {};
  });
}

export function supprimerSousTache(id: string, profil: Profil): Promise<object> {
  return db.$transaction(async (tx) => {
    const avant = await sousTacheVisible(tx, profil, id);
    exiger(peutGererSousTaches(profil, avant.activite));
    await tx.sousTache.delete({ where: { id } });
    await tracer(tx, avant.activiteId, profil.id, "SOUS_TACHE_SUPPRIMEE", avant.libelle, null);
    return {};
  });
}
