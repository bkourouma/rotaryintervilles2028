// Notifications des relances dues. Une seule par porteur, échange et date de relance, et
// seulement si le porteur a encore accès au module. Le texte ne porte ni nom d'entreprise
// ni montant : une notification peut survivre au retrait d'un accès.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { aujourdhui, formaterJour } from "@/server/projet/dates";
import { chargerProfil } from "@/server/projet/profil";

import { cleRelance } from "../constantes";
import { peutEtreCharge, versProfilSponsoring } from "../droits";

export interface RelanceNotifiable {
  id: string;
  relanceLe: string | null;
  relanceFaiteLe: Date | null;
  entreprise: { porteurId: string | null };
}

export function relanceDue(
  { relanceLe, relanceFaiteLe }: Pick<RelanceNotifiable, "relanceLe" | "relanceFaiteLe">,
  jour: string = aujourdhui(),
): boolean {
  return relanceLe !== null && relanceFaiteLe === null && relanceLe <= jour;
}

/** Vrai si une notification vient d'être écrite. */
export async function notifierRelance(
  tx: Prisma.TransactionClient,
  echange: RelanceNotifiable,
  jour: string = aujourdhui(),
): Promise<boolean> {
  const { id, relanceLe } = echange;
  const compteId = echange.entreprise.porteurId;
  if (!compteId || !relanceLe || !relanceDue(echange, jour)) return false;
  const porteur = await chargerProfil(compteId, tx);
  if (!porteur || !peutEtreCharge(versProfilSponsoring(porteur))) return false;
  const cle = cleRelance(id, relanceLe);
  if ((await tx.notification.count({ where: { compteId, cle } })) > 0) return false;
  await tx.notification.create({
    data: {
      compteId,
      cle,
      type: "ECHEANCE_PROCHE",
      texte: `Une relance de sponsoring est à faire depuis le ${formaterJour(relanceLe)}.`,
    },
  });
  return true;
}

/** La relance est faite ou déplacée : l'annonce en attente n'a plus d'objet. */
export async function cloreNotifications(
  tx: Prisma.TransactionClient,
  echangeId: string,
  relanceLe: string | null,
): Promise<void> {
  if (!relanceLe) return;
  await tx.notification.updateMany({
    where: { cle: cleRelance(echangeId, relanceLe), lueLe: null },
    data: { lueLe: new Date() },
  });
}

/** Sans session ni droit propre : réservé à la route protégée par `CRON_SECRET`. */
export async function emettreRelances(maintenant: Date = new Date()): Promise<number> {
  const jour = aujourdhui(maintenant);
  return db.$transaction(async (tx) => {
    const dues = await tx.echangeSponsor.findMany({
      where: {
        relanceLe: { lte: jour },
        relanceFaiteLe: null,
        entreprise: { porteurId: { not: null } },
      },
      orderBy: [{ relanceLe: "asc" }, { id: "asc" }],
      select: {
        id: true,
        relanceLe: true,
        relanceFaiteLe: true,
        entreprise: { select: { porteurId: true } },
      },
    });
    let nombre = 0;
    for (const echange of dues) {
      if (await notifierRelance(tx, echange, jour)) nombre += 1;
    }
    return nombre;
  });
}
