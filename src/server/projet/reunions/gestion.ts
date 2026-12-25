// Création, modification, validation et suppression des comptes rendus.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import {
  exiger,
  peutCreerCompteRendu,
  peutEtreAffecte,
  peutRouvrirCompteRendu,
  peutSupprimerCompteRendu,
  peutValiderCompteRendu,
  peutVoirCompteRendu,
} from "../droits";
import { notifier } from "../notifier";
import { listerProfils, type Profil } from "../profil";
import type { CreationCompteRendu, ModificationCompteRendu } from "../validation/reunions";

import { compteRenduVisible, MESSAGES_COMPTE_RENDU as MESSAGES } from "./commun";

type Action = CreationCompteRendu["actions"][number];

const colonnesAction = (
  { libelle, commission, responsableId, echeance }: Action,
  ordre: number,
) => ({
  libelle,
  ordre,
  commission: commission ?? null,
  responsableId: responsableId ?? null,
  echeance: echeance ?? null,
});

async function verifierPresents(tx: Prisma.TransactionClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const actifs = await listerProfils({ ids, client: tx });
  if (actifs.length !== ids.length) {
    throw new ErreurMetier(MESSAGES.PRESENT_INVALIDE, "presentIds");
  }
}

/**
 * Le compte chargé d'une action doit être actif et, si la commission est connue, pouvoir
 * y recevoir une activité. La conversion le revérifie.
 */
async function verifierResponsables(
  tx: Prisma.TransactionClient,
  commissionReunion: string | null,
  cibles: { rang: number; id: string; commission: string | null | undefined }[],
): Promise<void> {
  if (cibles.length === 0) return;
  const profils = await listerProfils({ ids: cibles.map(({ id }) => id), client: tx });
  for (const { rang, id, commission } of cibles) {
    const cible = profils.find((p) => p.id === id);
    const visee = commission ?? commissionReunion;
    if (!cible || (visee && !peutEtreAffecte(cible, visee))) {
      throw new ErreurMetier(MESSAGES.RESPONSABLE_INVALIDE, `actions.${rang}.responsableId`);
    }
  }
}

export function creerCompteRendu(
  donnees: CreationCompteRendu,
  profil: Profil,
): Promise<{ id: string }> {
  const { presentIds, invites, decisions, actions, ...champs } = donnees;
  const commission = champs.commission ?? null;
  exiger(peutCreerCompteRendu(profil, { commission }));
  return db.$transaction(async (tx) => {
    await verifierPresents(tx, presentIds);
    await verifierResponsables(
      tx,
      commission,
      actions.flatMap((action, rang) =>
        action.responsableId
          ? [{ rang, id: action.responsableId, commission: action.commission }]
          : [],
      ),
    );
    const { id } = await tx.compteRendu.create({
      data: {
        ...champs,
        auteurId: profil.id,
        presents: {
          create: [
            ...presentIds.map((compteId) => ({ compteId })),
            ...invites.map((nomInvite) => ({ nomInvite })),
          ],
        },
        decisions: { create: decisions.map((texte, ordre) => ({ texte, ordre })) },
        actions: { create: actions.map(colonnesAction) },
      },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "COMPTE_RENDU_CREE", cible: id }, tx);
    return { id };
  });
}

async function remplacerActions(
  tx: Prisma.TransactionClient,
  compteRenduId: string,
  commissionReunion: string | null,
  actions: NonNullable<ModificationCompteRendu["actions"]>,
): Promise<void> {
  const existantes = await tx.actionDecidee.findMany({ where: { compteRenduId } });
  const parId = new Map(existantes.map((action) => [action.id, action]));
  const gardees = new Set<string>();
  for (const [rang, { id }] of actions.entries()) {
    if (!id) continue;
    if (!parId.has(id) || gardees.has(id)) {
      throw new ErreurMetier(MESSAGES.ACTION_INTROUVABLE, `actions.${rang}.id`);
    }
    gardees.add(id);
  }
  const retirees = existantes.filter(({ id }) => !gardees.has(id));
  if (retirees.some(({ activiteId }) => activiteId !== null)) {
    throw new ErreurMetier(MESSAGES.ACTION_CONVERTIE_RETIREE, "actions");
  }
  // Un choix inchangé reste enregistrable, même si le compte a été désactivé depuis.
  await verifierResponsables(
    tx,
    commissionReunion,
    actions.flatMap((action, rang) =>
      action.responsableId &&
      action.responsableId !== parId.get(action.id ?? "")?.responsableId
        ? [{ rang, id: action.responsableId, commission: action.commission }]
        : [],
    ),
  );
  await tx.actionDecidee.deleteMany({ where: { id: { in: retirees.map(({ id }) => id) } } });
  for (const [ordre, action] of actions.entries()) {
    // `activiteId` n'est jamais écrit ici : le lien d'une action convertie survit.
    const data = colonnesAction(action, ordre);
    if (action.id) await tx.actionDecidee.update({ where: { id: action.id }, data });
    else await tx.actionDecidee.create({ data: { ...data, compteRenduId } });
  }
}

export function modifierCompteRendu(
  donnees: ModificationCompteRendu,
  profil: Profil,
): Promise<{ id: string }> {
  const { id, presentIds, invites, decisions, actions, ...champs } = donnees;
  return db.$transaction(async (tx) => {
    const avant = await compteRenduVisible(tx, profil, id);
    exiger(peutCreerCompteRendu(profil, avant));
    if (avant.statut !== "BROUILLON") throw new ErreurMetier(MESSAGES.VERROUILLE);
    const commission = champs.commission === undefined ? avant.commission : champs.commission;
    if (commission !== avant.commission) {
      exiger(peutCreerCompteRendu(profil, { commission }));
    }

    if (presentIds) {
      const anciens = await tx.presentCompteRendu.findMany({
        where: { compteRenduId: id, compteId: { not: null } },
        select: { compteId: true },
      });
      const deja = new Set(anciens.map(({ compteId }) => compteId));
      await verifierPresents(tx, presentIds.filter((compteId) => !deja.has(compteId)));
      await tx.presentCompteRendu.deleteMany({
        where: { compteRenduId: id, compteId: { not: null } },
      });
      await tx.presentCompteRendu.createMany({
        data: presentIds.map((compteId) => ({ compteRenduId: id, compteId })),
      });
    }
    if (invites) {
      await tx.presentCompteRendu.deleteMany({ where: { compteRenduId: id, compteId: null } });
      await tx.presentCompteRendu.createMany({
        data: invites.map((nomInvite) => ({ compteRenduId: id, nomInvite })),
      });
    }
    if (decisions) {
      await tx.decisionReunion.deleteMany({ where: { compteRenduId: id } });
      await tx.decisionReunion.createMany({
        data: decisions.map((texte, ordre) => ({ compteRenduId: id, texte, ordre })),
      });
    }
    if (actions) await remplacerActions(tx, id, commission, actions);

    // `updatedAt` bouge aussi quand seules les listes changent.
    await tx.compteRendu.update({ where: { id }, data: { ...champs, updatedAt: new Date() } });
    await journaliser({ acteur: profil.id, action: "COMPTE_RENDU_MODIFIE", cible: id }, tx);
    return { id };
  });
}

/** Verrouille le compte rendu et prévient les présents et les membres de la commission. */
export function validerCompteRendu(id: string, profil: Profil): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const compteRendu = await compteRenduVisible(tx, profil, id);
    exiger(peutCreerCompteRendu(profil, compteRendu));
    if (compteRendu.statut === "VALIDE") throw new ErreurMetier(MESSAGES.DEJA_VALIDE);
    exiger(peutValiderCompteRendu(profil, compteRendu));
    await tx.compteRendu.update({
      where: { id },
      data: { statut: "VALIDE", valideLe: new Date(), valideParId: profil.id },
    });

    const presents = await tx.presentCompteRendu.findMany({
      where: { compteRenduId: id },
      select: { compteId: true },
    });
    const presentIds = new Set(presents.map(({ compteId }) => compteId));
    const { commission } = compteRendu;
    const destinataires = (await listerProfils({ client: tx })).filter(
      (p) =>
        (presentIds.has(p.id) || p.appartenances.some((a) => a.commission === commission)) &&
        peutVoirCompteRendu(p, { commission, statut: "VALIDE" }),
    );
    await notifier(
      { type: "DECISION_REUNION", compteRendu },
      { destinataires: destinataires.map((p) => p.id), acteurId: profil.id },
      tx,
    );
    await journaliser({ acteur: profil.id, action: "COMPTE_RENDU_VALIDE", cible: id }, tx);
    return { id };
  });
}

export function rouvrirCompteRendu(id: string, profil: Profil): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const compteRendu = await compteRenduVisible(tx, profil, id);
    exiger(peutRouvrirCompteRendu(profil, { ...compteRendu, statut: "VALIDE" }));
    if (compteRendu.statut === "BROUILLON") throw new ErreurMetier(MESSAGES.DEJA_BROUILLON);
    await tx.compteRendu.update({
      where: { id },
      data: { statut: "BROUILLON", valideLe: null, valideParId: null },
    });
    await journaliser({ acteur: profil.id, action: "COMPTE_RENDU_ROUVERT", cible: id }, tx);
    return { id };
  });
}

export function supprimerCompteRendu(id: string, profil: Profil): Promise<object> {
  return db.$transaction(async (tx) => {
    const compteRendu = await compteRenduVisible(tx, profil, id);
    if (peutRouvrirCompteRendu(profil, compteRendu)) {
      throw new ErreurMetier(MESSAGES.VERROUILLE);
    }
    exiger(peutSupprimerCompteRendu(profil, compteRendu));
    // Pièces retirées comprises : elles restent rattachées en base.
    if ((await tx.pieceJointe.count({ where: { compteRenduId: id } })) > 0) {
      throw new ErreurMetier(MESSAGES.PIECES_JOINTES);
    }
    const converties = await tx.actionDecidee.count({
      where: { compteRenduId: id, activiteId: { not: null } },
    });
    if (converties > 0) throw new ErreurMetier(MESSAGES.ACTIONS_CONVERTIES);
    await tx.compteRendu.delete({ where: { id } });
    await journaliser({ acteur: profil.id, action: "COMPTE_RENDU_SUPPRIME", cible: id }, tx);
    return {};
  });
}
