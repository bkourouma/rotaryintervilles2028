// Vue « suivre mon inscription » : seuls les champs listés ici sortent de la base.
import { db } from "@/server/db";
import { trouverCible } from "@/server/inscriptions/cible";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { choisirPrestataire } from "@/server/paiement/configuration";
import { refuseEnLigne } from "@/server/paiement/plafond";
import type {
  CodeFormule,
  Hebergement,
  JourArrivee,
  ModeTransport,
  MoyenPaiement,
  Qualite,
  StatutDossier,
  StatutPaiement,
  TailleTshirt,
  TypeDossier,
} from "@/server/validation/constantes";
import type { DonneesRecherche } from "@/server/validation/inscription";

export const INSCRIPTION_INTROUVABLE =
  "Aucune inscription ne correspond à cette référence et à cette adresse e-mail.";

const PAIEMENTS_AFFICHES = 5;

export interface VuePaiement {
  statut: StatutPaiement;
  moyen: MoyenPaiement | null;
  referenceDeclaree: string | null;
  date: Date;
  motifRefus: string | null;
}

export interface VueParticipant {
  id: string;
  nom: string;
  prenoms: string;
  qualite: Qualite;
  formule: CodeFormule;
  tarifFcfa: number;
  tailleTshirt: TailleTshirt;
  jourArrivee: JourArrivee;
  modeTransport: ModeTransport;
  hebergement: Hebergement;
  besoinNavette: boolean;
  sortieAgroforesterie: boolean;
  apresMidiBogats: boolean;
}

export interface VueDossier {
  genre: "dossier";
  reference: string;
  type: TypeDossier;
  payeurNom: string;
  payeurPrenoms: string;
  statut: StatutDossier;
  montantTotalFcfa: number;
  participants: VueParticipant[];
  paiements: VuePaiement[];
  /** Présent et vrai si le paiement en ligne refuse ce montant : proposer le virement. */
  virementRequis?: boolean;
}

export interface VueClub {
  genre: "club";
  reference: string;
  nomClub: string;
  ville: string;
  contactNom: string;
  contactPrenoms: string;
  nombreDelegues: number | null;
  statut: StatutDossier;
  montantFcfa: number;
  paiements: VuePaiement[];
  /** Même sens que `VueDossier.virementRequis`. */
  virementRequis?: boolean;
}

export type VueInscription = VueDossier | VueClub;

const derniersPaiements = {
  select: {
    statut: true,
    moyen: true,
    referenceDeclaree: true,
    createdAt: true,
    motifRefus: true,
  },
  orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
  take: PAIEMENTS_AFFICHES,
};

function vuesPaiements(
  paiements: (Omit<VuePaiement, "date"> & { createdAt: Date })[],
): VuePaiement[] {
  return paiements.map(({ createdAt, ...p }) => ({ ...p, date: createdAt }));
}

/** Champ absent quand le paiement en ligne n'oppose rien. */
function indicationVirement(montantFcfa: number): { virementRequis?: true } {
  return refuseEnLigne(choisirPrestataire(), montantFcfa) ? { virementRequis: true } : {};
}

export async function consulterInscription({
  reference,
  email,
}: DonneesRecherche): Promise<VueInscription> {
  const cible = await trouverCible(reference, email);
  if (!cible) throw new ErreurMetier(INSCRIPTION_INTROUVABLE);

  if (cible.genre === "club") {
    const { paiements, ...club } = await db.inscriptionClub.findUniqueOrThrow({
      where: { id: cible.id },
      select: {
        reference: true,
        nomClub: true,
        ville: true,
        contactNom: true,
        contactPrenoms: true,
        nombreDelegues: true,
        statut: true,
        montantFcfa: true,
        paiements: derniersPaiements,
      },
    });
    return {
      genre: "club",
      ...club,
      paiements: vuesPaiements(paiements),
      ...indicationVirement(club.montantFcfa),
    };
  }

  const { paiements, ...dossier } = await db.dossierInscription.findUniqueOrThrow({
    where: { id: cible.id },
    select: {
      reference: true,
      type: true,
      payeurNom: true,
      payeurPrenoms: true,
      statut: true,
      montantTotalFcfa: true,
      participants: {
        select: {
          id: true,
          nom: true,
          prenoms: true,
          qualite: true,
          formule: true,
          tarifFcfa: true,
          tailleTshirt: true,
          jourArrivee: true,
          modeTransport: true,
          hebergement: true,
          besoinNavette: true,
          sortieAgroforesterie: true,
          apresMidiBogats: true,
        },
        // Les cuid sont croissants : ordre de saisie.
        orderBy: { id: "asc" },
      },
      paiements: derniersPaiements,
    },
  });
  return {
    genre: "dossier",
    ...dossier,
    paiements: vuesPaiements(paiements),
    ...indicationVirement(dossier.montantTotalFcfa),
  };
}
