import { db } from "@/server/db";
import { trouverCible } from "@/server/inscriptions/cible";
import type { DossierCree } from "@/server/inscriptions/creation";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { INSCRIPTION_INTROUVABLE } from "@/server/inscriptions/recherche";
import { journaliser } from "@/server/journal";
import { tarifDeFormule } from "@/server/tarifs";
import type { StatutDossier } from "@/server/validation/constantes";
import {
  formuleAutorisee,
  MESSAGE_FORMULE_ROTARACT,
  type DonneesChangementFormule,
} from "@/server/validation/inscription";

export const REFUS_CHANGEMENT: Record<
  Exclude<StatutDossier, "EN_ATTENTE_PAIEMENT">,
  string
> = {
  PAIEMENT_A_VERIFIER:
    "Un paiement est en cours de vérification\u00A0: la formule ne peut plus être modifiée.",
  PAYE: "Ce dossier est déjà payé\u00A0: la formule ne peut plus être modifiée.",
  ANNULE: "Ce dossier est annulé\u00A0: la formule ne peut plus être modifiée.",
};

export const CLUB_SANS_FORMULE = "Une inscription de club ne comporte pas de formule.";
export const PARTICIPANT_INTROUVABLE = "Ce participant n’appartient pas à ce dossier.";
export const DOSSIER_MODIFIE =
  "Le dossier vient d’être modifié. Actualisez la page puis réessayez.";

export async function modifierFormule({
  reference,
  email,
  participantId,
  formule,
}: DonneesChangementFormule): Promise<DossierCree> {
  const cible = await trouverCible(reference, email);
  if (!cible) throw new ErreurMetier(INSCRIPTION_INTROUVABLE);
  if (cible.genre !== "dossier") throw new ErreurMetier(CLUB_SANS_FORMULE);

  return db.$transaction(async (tx) => {
    const dossier = await tx.dossierInscription.findUniqueOrThrow({
      where: { id: cible.id },
      include: { participants: true },
    });
    if (dossier.statut !== "EN_ATTENTE_PAIEMENT") {
      throw new ErreurMetier(REFUS_CHANGEMENT[dossier.statut]);
    }

    const participant = dossier.participants.find((p) => p.id === participantId);
    if (!participant) {
      throw new ErreurMetier(PARTICIPANT_INTROUVABLE, "participantId");
    }
    if (!formuleAutorisee(participant.qualite, formule)) {
      throw new ErreurMetier(MESSAGE_FORMULE_ROTARACT, "formule");
    }

    const inchange = {
      reference: dossier.reference,
      montantTotalFcfa: dossier.montantTotalFcfa,
      statut: dossier.statut,
    };
    // Rien à changer : les paiements initiés restent valables.
    if (participant.formule === formule) return inchange;

    // Les tarifs enregistrés des autres participants sont conservés.
    const tarifFcfa = tarifDeFormule(formule);
    const montantTotalFcfa = dossier.participants.reduce(
      (total, p) => total + (p.id === participant.id ? tarifFcfa : p.tarifFcfa),
      0,
    );

    const { count } = await tx.dossierInscription.updateMany({
      where: { id: dossier.id, statut: "EN_ATTENTE_PAIEMENT" },
      data: { montantTotalFcfa },
    });
    if (count !== 1) throw new ErreurMetier(DOSSIER_MODIFIE);

    await tx.participant.update({
      where: { id: participant.id },
      data: { formule, tarifFcfa },
    });
    await tx.paiement.updateMany({
      where: { dossierId: dossier.id, statut: "INITIE" },
      data: { statut: "ANNULE" },
    });
    await journaliser(
      {
        acteur: "payeur",
        action: "CHANGEMENT_FORMULE",
        cible: dossier.reference,
        details: `participant ${participant.id}\u00A0: ${participant.formule} -> ${formule}\u00A0; total ${dossier.montantTotalFcfa} -> ${montantTotalFcfa} FCFA`,
      },
      tx,
    );

    return { ...inchange, montantTotalFcfa };
  });
}
