import { envoyerConfirmationInscription } from "@/server/courriels";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import {
  avecReferenceUnique,
  estCollisionUnicite,
  genererReferenceClub,
  genererReferenceDossier,
} from "@/server/reference";
import { indicationVirement } from "@/server/inscriptions/virement";
import { COTISATION_CLUB_FCFA, tarifDeFormule, totalParticipants } from "@/server/tarifs";
import type { DonneesInscriptionClub } from "@/server/validation/club";
import type { StatutDossier } from "@/server/validation/constantes";
import type { DonneesDossier } from "@/server/validation/inscription";

export interface DossierCree {
  reference: string;
  montantTotalFcfa: number;
  statut: StatutDossier;
  /** Présent et vrai si le paiement en ligne refuse ce montant : proposer le virement. */
  virementRequis?: boolean;
}

export interface ClubCree {
  reference: string;
  montantFcfa: number;
  statut: StatutDossier;
  /** Même sens que `DossierCree.virementRequis`. */
  virementRequis?: boolean;
}

/** La clé est connue, mais pour une autre adresse : rien n'est révélé du dossier. */
export const CLE_IDEMPOTENCE_REFUSEE =
  "Cette demande ne peut pas être traitée. Rechargez la page puis recommencez.";

function exigerMemeEmail(enregistre: string, saisi: string): void {
  if (enregistre.toLowerCase() !== saisi) throw new ErreurMetier(CLE_IDEMPOTENCE_REFUSEE);
}

/** Dossier déjà créé avec cette clé, dans son état actuel. */
async function dossierDejaCree(cle: string, email: string): Promise<DossierCree | null> {
  const dossier = await db.dossierInscription.findUnique({
    where: { cleIdempotence: cle },
    select: { reference: true, payeurEmail: true, montantTotalFcfa: true, statut: true },
  });
  if (!dossier) return null;
  exigerMemeEmail(dossier.payeurEmail, email);
  const { reference, montantTotalFcfa, statut } = dossier;
  return { reference, montantTotalFcfa, statut, ...indicationVirement(montantTotalFcfa) };
}

async function clubDejaCree(cle: string, email: string): Promise<ClubCree | null> {
  const club = await db.inscriptionClub.findUnique({
    where: { cleIdempotence: cle },
    select: { reference: true, contactEmail: true, montantFcfa: true, statut: true },
  });
  if (!club) return null;
  exigerMemeEmail(club.contactEmail, email);
  const { reference, montantFcfa, statut } = club;
  return { reference, montantFcfa, statut, ...indicationVirement(montantFcfa) };
}

/**
 * Crée l'inscription sous une référence unique, sauf si la clé d'idempotence a
 * déjà servi. Un envoi simultané perd sur la contrainte d'unicité : il est alors
 * reconnu ici, avant que `avecReferenceUnique` ne la prenne pour une collision de
 * référence.
 */
async function creerUneFois<T, E>(
  generer: () => string,
  creer: (reference: string) => Promise<T>,
  dejaCree: () => Promise<E | null>,
): Promise<{ cree: T; existant?: undefined } | { cree?: undefined; existant: E }> {
  const connu = await dejaCree();
  if (connu) return { existant: connu };
  return avecReferenceUnique(generer, async (reference) => {
    try {
      return { cree: await creer(reference) };
    } catch (erreur) {
      if (estCollisionUnicite(erreur)) {
        const existant = await dejaCree();
        if (existant) return { existant };
      }
      throw erreur;
    }
  });
}

export async function enregistrerDossier(
  donnees: DonneesDossier,
): Promise<DossierCree> {
  const { type, payeur, participants, cleIdempotence } = donnees;
  const montantTotalFcfa = totalParticipants(participants);

  const { cree: dossier, existant } = await creerUneFois(
    genererReferenceDossier,
    (reference) =>
      db.dossierInscription.create({
        data: {
          reference,
          cleIdempotence,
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
    async () =>
      cleIdempotence ? dossierDejaCree(cleIdempotence, payeur.email) : null,
  );
  if (existant) return existant;

  await envoyerConfirmationInscription({
    reference: dossier.reference,
    email: payeur.email,
    prenoms: payeur.prenoms,
    nom: payeur.nom,
    montantFcfa: montantTotalFcfa,
  });

  return {
    reference: dossier.reference,
    montantTotalFcfa,
    statut: dossier.statut,
    ...indicationVirement(montantTotalFcfa),
  };
}

export async function enregistrerClub(
  donnees: DonneesInscriptionClub,
): Promise<ClubCree> {
  const { nomClub, ville, contact, nombreDelegues, cleIdempotence } = donnees;
  const montantFcfa = COTISATION_CLUB_FCFA;

  const { cree: club, existant } = await creerUneFois(
    genererReferenceClub,
    (reference) =>
      db.inscriptionClub.create({
        data: {
          reference,
          cleIdempotence,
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
    async () => (cleIdempotence ? clubDejaCree(cleIdempotence, contact.email) : null),
  );
  if (existant) return existant;

  await envoyerConfirmationInscription({
    reference: club.reference,
    email: contact.email,
    prenoms: contact.prenoms,
    nom: contact.nom,
    montantFcfa,
  });

  return {
    reference: club.reference,
    montantFcfa,
    statut: club.statut,
    ...indicationVirement(montantFcfa),
  };
}
