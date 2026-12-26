import { envoyerConfirmationInscription } from "@/server/courriels";
import { db } from "@/server/db";
import {
  avecReferenceUnique,
  genererReferenceClub,
  genererReferenceDossier,
} from "@/server/reference";
import { COTISATION_CLUB_FCFA, tarifDeFormule, totalParticipants } from "@/server/tarifs";
import type { DonneesInscriptionClub } from "@/server/validation/club";
import type { StatutDossier } from "@/server/validation/constantes";
import type { DonneesDossier } from "@/server/validation/inscription";

export interface DossierCree {
  reference: string;
  montantTotalFcfa: number;
  statut: StatutDossier;
}

export interface ClubCree {
  reference: string;
  montantFcfa: number;
  statut: StatutDossier;
}

export async function enregistrerDossier(
  donnees: DonneesDossier,
): Promise<DossierCree> {
  const { type, payeur, participants } = donnees;
  const montantTotalFcfa = totalParticipants(participants);

  const dossier = await avecReferenceUnique(genererReferenceDossier, (reference) =>
    db.dossierInscription.create({
      data: {
        reference,
        type,
        payeurNom: payeur.nom,
        payeurPrenoms: payeur.prenoms,
        payeurEmail: payeur.email,
        payeurTelephone: payeur.telephone,
        accordInformation: payeur.accordInformation,
        montantTotalFcfa,
        participants: {
          create: participants.map((p) => ({
            ...p,
            tarifFcfa: tarifDeFormule(p.formule),
          })),
        },
      },
    }),
  );

  await envoyerConfirmationInscription({
    reference: dossier.reference,
    email: payeur.email,
    prenoms: payeur.prenoms,
    nom: payeur.nom,
    montantFcfa: montantTotalFcfa,
  });

  return { reference: dossier.reference, montantTotalFcfa, statut: dossier.statut };
}

export async function enregistrerClub(
  donnees: DonneesInscriptionClub,
): Promise<ClubCree> {
  const { nomClub, ville, contact, nombreDelegues } = donnees;
  const montantFcfa = COTISATION_CLUB_FCFA;

  const club = await avecReferenceUnique(genererReferenceClub, (reference) =>
    db.inscriptionClub.create({
      data: {
        reference,
        nomClub,
        ville,
        contactNom: contact.nom,
        contactPrenoms: contact.prenoms,
        contactFonction: contact.fonction,
        contactEmail: contact.email,
        contactTelephone: contact.telephone,
        accordInformation: contact.accordInformation,
        nombreDelegues,
        montantFcfa,
      },
    }),
  );

  await envoyerConfirmationInscription({
    reference: club.reference,
    email: contact.email,
    prenoms: contact.prenoms,
    nom: contact.nom,
    montantFcfa,
  });

  return { reference: club.reference, montantFcfa, statut: club.statut };
}
