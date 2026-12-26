// Lecture des notifications d'un compte. Toutes les requêtes portent sur `compteId` : un
// compte n'atteint jamais les notifications d'un autre. Leur création est dans
// `../notifier.ts`.
import { db } from "@/server/db";

import { ErreurMetier } from "../action";
import type { TypeNotification } from "../constantes";

export const NOTIFICATION_INTROUVABLE = "Notification introuvable.";

export interface NotificationLue {
  id: string;
  type: TypeNotification;
  texte: string;
  activiteId: string | null;
  commentaireId: string | null;
  compteRenduId: string | null;
  depenseId: string | null;
  lue: boolean;
  creeeLe: string;
}

export async function lister(
  compteId: string,
  {
    page,
    parPage,
    nonLuesSeulement,
  }: { page: number; parPage: number; nonLuesSeulement: boolean },
) {
  const where = { compteId, ...(nonLuesSeulement && { lueLe: null }) };
  const lignes = await db.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * parPage,
    take: parPage,
  });
  const notifications: NotificationLue[] = lignes.map((n) => ({
    id: n.id,
    type: n.type,
    texte: n.texte,
    activiteId: n.activiteId,
    commentaireId: n.commentaireId,
    compteRenduId: n.compteRenduId,
    depenseId: n.depenseId,
    lue: n.lueLe !== null,
    creeeLe: n.createdAt.toISOString(),
  }));
  return {
    notifications,
    total: await db.notification.count({ where }),
    nonLues: await compterNonLues(compteId),
    page,
    parPage,
  };
}

export function compterNonLues(compteId: string): Promise<number> {
  return db.notification.count({ where: { compteId, lueLe: null } });
}

/** Sans effet si elle est déjà lue. Celle d'un autre compte est « introuvable ». */
export async function marquerLue(compteId: string, id: string): Promise<void> {
  const { count } = await db.notification.updateMany({
    where: { id, compteId, lueLe: null },
    data: { lueLe: new Date() },
  });
  if (count === 0 && (await db.notification.count({ where: { id, compteId } })) === 0) {
    throw new ErreurMetier(NOTIFICATION_INTROUVABLE);
  }
}

/** Renvoie le nombre de notifications qui étaient non lues. */
export async function marquerToutesLues(compteId: string): Promise<number> {
  const { count } = await db.notification.updateMany({
    where: { compteId, lueLe: null },
    data: { lueLe: new Date() },
  });
  return count;
}

export function lirePreferences(compteId: string) {
  return db.compteComite.findUniqueOrThrow({
    where: { id: compteId },
    select: { rappelsCourriel: true },
  });
}

export function enregistrerPreferences(compteId: string, rappelsCourriel: boolean) {
  return db.compteComite.update({
    where: { id: compteId },
    data: { rappelsCourriel },
    select: { rappelsCourriel: true },
  });
}
