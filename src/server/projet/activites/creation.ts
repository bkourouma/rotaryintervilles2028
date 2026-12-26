// Création d'une activité. Sert à l'action et à la conversion d'une décision de réunion.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import { exiger, peutCreerActivite } from "../droits";
import { notifier } from "../notifier";
import type { Profil } from "../profil";
import { DEBUT_APRES_ECHEANCE, type CreationActivite } from "../validation/activites";

import { historiser, verifierAffectations, verifierJalon } from "./commun";

/** Données déjà validées : seuls `titre` et `commission` sont obligatoires. */
export type DonneesNouvelleActivite = Pick<CreationActivite, "titre" | "commission"> &
  Partial<CreationActivite>;

/**
 * Crée une activité « à faire » dans la transaction de l'appelant : droits, comptes
 * visés, jalon, historique, journal et notification compris. Lève `AccesRefuseError`
 * ou `ErreurMetier` : la transaction de l'appelant est alors annulée.
 */
export async function creerActiviteDans(
  tx: Prisma.TransactionClient,
  profil: Profil,
  donnees: DonneesNouvelleActivite,
): Promise<{ id: string }> {
  const {
    titre,
    commission,
    description,
    responsableId = null,
    participantIds = [],
    priorite = "NORMALE",
    dateDebut,
    echeance,
    jalonId,
    etiquettes = [],
  } = donnees;

  exiger(peutCreerActivite(profil, commission));
  if (dateDebut && echeance && dateDebut > echeance) {
    throw new ErreurMetier(DEBUT_APRES_ECHEANCE, "echeance");
  }
  const participants = [...new Set(participantIds)];
  await verifierAffectations(tx, commission, [
    ...(responsableId ? [{ champ: "responsableId" as const, id: responsableId }] : []),
    ...participants.map((id) => ({ champ: "participantIds" as const, id })),
  ]);
  if (jalonId) {
    await verifierJalon(
      tx,
      profil,
      {
        commission,
        statut: "A_FAIRE",
        responsableId,
        participants: participants.map((compteId) => ({ compteId })),
      },
      jalonId,
    );
  }

  const { id } = await tx.activite.create({
    data: {
      titre,
      commission,
      description,
      responsableId,
      priorite,
      dateDebut,
      echeance,
      jalonId,
      auteurId: profil.id,
      participants: { create: participants.map((compteId) => ({ compteId })) },
      etiquettes: { create: etiquettes },
    },
    select: { id: true },
  });
  await historiser(tx, id, profil.id, [{ champ: "creation", avant: null, apres: titre }]);
  await journaliser({ acteur: profil.id, action: "ACTIVITE_CREEE", cible: id }, tx);
  await notifier(
    { type: "ACTIVITE_ATTRIBUEE", activite: { id, titre } },
    { destinataires: [responsableId, ...participants], acteurId: profil.id },
    tx,
  );
  return { id };
}

export function creerActivite(donnees: CreationActivite, profil: Profil) {
  return db.$transaction((tx) => creerActiviteDans(tx, profil, donnees));
}
