// Modification, statut et avancement d'une activité. Tout se lit et s'écrit dans la
// même transaction : l'historique dit exactement ce qui a changé.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import { estClos } from "../constantes";
import {
  exiger,
  peutChangerStatutActivite,
  peutDeplacerActivite,
  peutModifierActivite,
  peutModifierAvancement,
} from "../droits";
import { notifier } from "../notifier";
import type { Profil } from "../profil";
import {
  DEBUT_APRES_ECHEANCE,
  type ChangementStatut,
  type ModificationActivite,
} from "../validation/activites";

import {
  activiteVisible,
  historiser,
  listeIds,
  listeLibelles,
  verifierAffectations,
  verifierJalon,
  type Changement,
} from "./commun";

export function modifierActivite(
  { id, ...saisie }: ModificationActivite,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await activiteVisible(tx, profil, id);
    exiger(peutModifierActivite(profil, avant));

    const commission = saisie.commission ?? avant.commission;
    const deplacee = commission !== avant.commission;
    if (deplacee) exiger(peutDeplacerActivite(profil, avant, commission));

    const garder = <T>(nouveau: T | undefined, ancien: T): T =>
      nouveau === undefined ? ancien : nouveau;
    const apres = {
      titre: garder(saisie.titre, avant.titre),
      description: garder(saisie.description, avant.description),
      commission,
      responsableId: garder(saisie.responsableId, avant.responsableId),
      priorite: garder(saisie.priorite, avant.priorite),
      dateDebut: garder(saisie.dateDebut, avant.dateDebut),
      echeance: garder(saisie.echeance, avant.echeance),
      jalonId: garder(saisie.jalonId, avant.jalonId),
    };
    if (apres.dateDebut && apres.echeance && apres.dateDebut > apres.echeance) {
      throw new ErreurMetier(DEBUT_APRES_ECHEANCE, "echeance");
    }

    const anciens = new Set(avant.participants.map(({ compteId }) => compteId));
    const nouveaux = new Set(saisie.participantIds ?? anciens);
    const ajoutes = [...nouveaux].filter((compteId) => !anciens.has(compteId));
    const retires = [...anciens].filter((compteId) => !nouveaux.has(compteId));
    const nouveauResponsable =
      apres.responsableId !== avant.responsableId ? apres.responsableId : null;

    // Les comptes déjà affectés ne sont recontrôlés que si la commission change.
    const responsableACtroler = deplacee ? apres.responsableId : nouveauResponsable;
    await verifierAffectations(tx, commission, [
      ...(responsableACtroler
        ? [{ champ: "responsableId" as const, id: responsableACtroler }]
        : []),
      ...(deplacee ? [...nouveaux] : ajoutes).map((compteId) => ({
        champ: "participantIds" as const,
        id: compteId,
      })),
    ]);
    if (apres.jalonId && (deplacee || apres.jalonId !== avant.jalonId)) {
      await verifierJalon(
        tx,
        profil,
        {
          commission,
          statut: avant.statut,
          responsableId: apres.responsableId,
          participants: [...nouveaux].map((compteId) => ({ compteId })),
        },
        apres.jalonId,
      );
    }

    const colonnes = [
      ["titre", "titre"],
      ["description", "description"],
      ["commission", "commission"],
      ["responsableId", "responsable"],
      ["priorite", "priorite"],
      ["dateDebut", "dateDebut"],
      ["echeance", "echeance"],
      ["jalonId", "jalon"],
    ] as const;
    const changements: Changement[] = colonnes
      .filter(([colonne]) => apres[colonne] !== avant[colonne])
      .map(([colonne, champ]) => ({ champ, avant: avant[colonne], apres: apres[colonne] }));

    if (ajoutes.length > 0 || retires.length > 0) {
      changements.push({
        champ: "participants",
        avant: listeIds(anciens),
        apres: listeIds(nouveaux),
      });
    }
    const etiquettes = saisie.etiquettes;
    const libellesAvant = listeLibelles(avant.etiquettes);
    const libellesApres = etiquettes ? listeLibelles(etiquettes) : libellesAvant;
    const etiquettesChangees = libellesApres !== libellesAvant;
    if (etiquettesChangees) {
      changements.push({ champ: "etiquettes", avant: libellesAvant, apres: libellesApres });
    }
    if (changements.length === 0) return { id };

    await tx.activite.update({
      where: { id },
      data: {
        ...apres,
        participants: {
          deleteMany: { compteId: { in: retires } },
          create: ajoutes.map((compteId) => ({ compteId })),
        },
        ...(etiquettesChangees && {
          etiquettes: { deleteMany: {}, create: etiquettes },
        }),
      },
    });
    await historiser(tx, id, profil.id, changements);
    await journaliser(
      {
        acteur: profil.id,
        action: "ACTIVITE_MODIFIEE",
        cible: id,
        details: changements.map(({ champ }) => champ).join(", "),
      },
      tx,
    );
    await notifier(
      { type: "ACTIVITE_ATTRIBUEE", activite: { id, titre: apres.titre } },
      { destinataires: [nouveauResponsable, ...ajoutes], acteurId: profil.id },
      tx,
    );
    return { id };
  });
}

async function enregistrer(
  tx: Prisma.TransactionClient,
  id: string,
  acteur: string,
  action: string,
  data: Prisma.ActiviteUpdateInput,
  changements: Changement[],
): Promise<void> {
  if (changements.length === 0) return;
  await tx.activite.update({ where: { id }, data });
  await historiser(tx, id, acteur, changements);
  await journaliser(
    {
      acteur,
      action,
      cible: id,
      details: changements.map(({ champ }) => champ).join(", "),
    },
    tx,
  );
}

export function changerStatut(
  { id, statut, motifBlocage }: ChangementStatut,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await activiteVisible(tx, profil, id);
    exiger(peutChangerStatutActivite(profil, avant, statut));

    const motif = statut === "BLOQUEE" ? (motifBlocage ?? null) : null;
    const changements: Changement[] = [];
    if (statut !== avant.statut) {
      changements.push({ champ: "statut", avant: avant.statut, apres: statut });
    }
    if (motif !== avant.motifBlocage) {
      changements.push({ champ: "motifBlocage", avant: avant.motifBlocage, apres: motif });
    }
    await enregistrer(
      tx,
      id,
      profil.id,
      "ACTIVITE_STATUT_CHANGE",
      {
        statut,
        motifBlocage: motif,
        // La date de clôture ne bouge que si le statut change.
        ...(statut !== avant.statut && { clotureeLe: estClos(statut) ? new Date() : null }),
      },
      changements,
    );
    return { id };
  });
}

export function modifierAvancement(
  { id, avancement }: { id: string; avancement: number },
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await activiteVisible(tx, profil, id);
    exiger(peutModifierAvancement(profil, avant));
    await enregistrer(
      tx,
      id,
      profil.id,
      "ACTIVITE_AVANCEMENT_CHANGE",
      { avancement },
      avancement === avant.avancement
        ? []
        : [{ champ: "avancement", avant: String(avant.avancement), apres: String(avancement) }],
    );
    return { id };
  });
}
