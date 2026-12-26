// Journal des échanges avec une entreprise, relances et activité liée.
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { creerActiviteDans } from "@/server/projet/activites/creation";
import { aujourdhui } from "@/server/projet/dates";
import { exiger, exigerVisible } from "@/server/projet/droits";

import type { TypeEchange } from "../constantes";
import { peutGererSponsors, peutVoirSponsors, type ProfilSponsoring } from "../droits";
import { entrepriseExistante } from "../engagements/entreprise";
import type {
  activiteEchangeSchema,
  ajoutEchangeSchema,
  listeEchangesSchema,
  modificationEchangeSchema,
} from "../validation/echanges";

import { cloreNotifications, notifierRelance, relanceDue } from "./relances";

export const MESSAGES_ECHANGE = {
  INTROUVABLE: "Échange introuvable.",
  SANS_RELANCE: "Aucune relance n’est en attente sur cet échange.",
  ACTIVITE_EXISTANTE: "Une activité est déjà liée à cet échange.",
} as const;

/** Commission des activités créées depuis un échange. */
export const COMMISSION_SPONSORING = "sponsoring-partenariats";

export interface EchangeLu {
  id: string;
  date: string;
  type: TypeEchange;
  resume: string;
  prochaineAction: string | null;
  relanceLe: string | null;
  relanceFaite: boolean;
  relanceDue: boolean;
  /** Le lien n'ouvre aucun droit sur l'activité. */
  activiteId: string | null;
  auteur: { id: string; nom: string };
  creeLe: string;
}

export async function lister(
  { entrepriseId, page, parPage }: z.output<typeof listeEchangesSchema>,
  profil: ProfilSponsoring,
) {
  exiger(peutVoirSponsors(profil));
  await entrepriseExistante(db, entrepriseId);
  const lignes = await db.echangeSponsor.findMany({
    where: { entrepriseId },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * parPage,
    take: parPage,
    include: { auteur: { select: { id: true, nom: true } } },
  });
  const jour = aujourdhui();
  const echanges: EchangeLu[] = lignes.map((e) => ({
    id: e.id,
    date: e.date,
    type: e.type,
    resume: e.resume,
    prochaineAction: e.prochaineAction,
    relanceLe: e.relanceLe,
    relanceFaite: e.relanceFaiteLe !== null,
    relanceDue: relanceDue(e, jour),
    activiteId: e.activiteId,
    auteur: e.auteur,
    creeLe: e.createdAt.toISOString(),
  }));
  const total = await db.echangeSponsor.count({ where: { entrepriseId } });
  return { echanges, total, page, parPage };
}

const CHAMPS_RELANCE = {
  id: true,
  relanceLe: true,
  relanceFaiteLe: true,
  activiteId: true,
  entreprise: { select: { porteurId: true } },
} satisfies Prisma.EchangeSponsorSelect;

async function relire(tx: Prisma.TransactionClient, profil: ProfilSponsoring, id: string) {
  return exigerVisible(
    await tx.echangeSponsor.findUnique({ where: { id }, select: CHAMPS_RELANCE }),
    () => peutVoirSponsors(profil),
    MESSAGES_ECHANGE.INTROUVABLE,
  );
}

export async function ajouter(
  donnees: z.output<typeof ajoutEchangeSchema>,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await entrepriseExistante(tx, donnees.entrepriseId);
    const echange = await tx.echangeSponsor.create({
      data: { ...donnees, auteurId: profil.id },
      select: CHAMPS_RELANCE,
    });
    const { id } = echange;
    await journaliser({ acteur: profil.id, action: "SPONSOR_ECHANGE_AJOUTE", cible: id }, tx);
    await notifierRelance(tx, echange);
    return { id };
  });
}

export async function modifier(
  { id, ...champs }: z.output<typeof modificationEchangeSchema>,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const avant = await relire(tx, profil, id);
    // Une nouvelle date rouvre la relance.
    const deplacee = champs.relanceLe !== undefined && champs.relanceLe !== avant.relanceLe;
    if (deplacee) await cloreNotifications(tx, id, avant.relanceLe);
    const apres = await tx.echangeSponsor.update({
      where: { id },
      data: { ...champs, ...(deplacee && { relanceFaiteLe: null }) },
      select: CHAMPS_RELANCE,
    });
    await journaliser({ acteur: profil.id, action: "SPONSOR_ECHANGE_MODIFIE", cible: id }, tx);
    await notifierRelance(tx, apres);
    return { id };
  });
}

export async function marquerRelanceFaite(
  id: string,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const echange = await relire(tx, profil, id);
    if (!echange.relanceLe || echange.relanceFaiteLe) {
      throw new ErreurMetier(MESSAGES_ECHANGE.SANS_RELANCE);
    }
    await tx.echangeSponsor.update({ where: { id }, data: { relanceFaiteLe: new Date() } });
    await cloreNotifications(tx, id, echange.relanceLe);
    await journaliser({ acteur: profil.id, action: "SPONSOR_RELANCE_FAITE", cible: id }, tx);
    return { id };
  });
}

/**
 * Passe par le service du module projet, avec SES droits : être habilité « sponsoring »
 * ne suffit pas pour créer une activité de la commission.
 */
export async function creerActivite(
  { echangeId, priorite, ...donnees }: z.output<typeof activiteEchangeSchema>,
  profil: ProfilSponsoring,
): Promise<{ id: string; activiteId: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const echange = await relire(tx, profil, echangeId);
    if (echange.activiteId) throw new ErreurMetier(MESSAGES_ECHANGE.ACTIVITE_EXISTANTE);
    const { id: activiteId } = await creerActiviteDans(tx, profil, {
      ...donnees,
      ...(priorite && { priorite }),
      commission: COMMISSION_SPONSORING,
    });
    await tx.echangeSponsor.update({ where: { id: echangeId }, data: { activiteId } });
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_ECHANGE_ACTIVITE_LIEE", cible: echangeId },
      tx,
    );
    return { id: echangeId, activiteId };
  });
}
