// Engagement d'une entreprise et échéancier des versements. Chaque écriture relit l'objet
// dans sa transaction. Le journal ne porte ni nom d'entreprise, ni montant, ni motif.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { CHAMPS_DROITS_DOCUMENT, peutVoirDocument } from "@/server/documents/droits";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { aujourdhui } from "@/server/projet/dates";
import { exiger, exigerVisible } from "@/server/projet/droits";

import type { MoyenVersement, NatureEngagement } from "../constantes";
import {
  CHAMPS_DROITS_VERSEMENT,
  peutAnnulerVersement,
  peutGererSponsors,
  peutModifierVersement,
  peutSupprimerVersement,
  peutReferencerDocument,
  peutValiderVersement,
  peutVoirSponsors,
  type ProfilSponsoring,
} from "../droits";
import { calculerEmpreinte } from "../empreinte";
import {
  CHAMPS_PIECE_LUE,
  compterPieces,
  piecesLues,
  type PieceSponsorLue,
} from "../pieces/lecture";
import type { DonneesEngagement } from "../validation/engagements";

import { entrepriseExistante } from "./entreprise";
import { etatVersement, totaliser, type EtatVersement, type TotauxSponsoring } from "./totaux";

export const MESSAGES_VERSEMENT = {
  INTROUVABLE: "Versement introuvable.",
  ENGAGEMENT_INTROUVABLE: "Aucun engagement n’est enregistré pour cette entreprise.",
  NUMERAIRE_REQUIS: "Un versement n’est possible que pour un engagement en numéraire.",
  VERSEMENTS_EXISTANTS:
    "Des versements sont enregistrés pour cette entreprise\u00A0: supprimez-les ou faites-les annuler d’abord.",
  VALIDE: "Ce versement est validé\u00A0: il ne se modifie plus.",
  ANNULE: "Ce versement est annulé.",
  SANS_RECEPTION: "Aucune réception n’est saisie pour ce versement.",
  AUTEUR:
    "Une réception ne peut pas être validée par un compte qui l’a saisie ou modifiée, ou qui a ajouté ou retiré un justificatif.",
  JUSTIFICATIF_OBLIGATOIRE:
    "Joignez un justificatif pour valider la réception. Un document de la bibliothèque ne vaut pas justificatif.",
  AVEC_JUSTIFICATIF:
    "Ce versement a eu un justificatif, même retiré\u00A0: il ne peut pas être supprimé.",
  DOCUMENT_INTROUVABLE: "Document introuvable.",
  MODIFIE:
    "Ce versement a été modifié entre-temps\u00A0: rechargez la page et vérifiez-le avant de recommencer.",
} as const;

/** Traces d'un compte qui a touché à une réception ou à ses justificatifs. */
export const ACTION_JUSTIFICATIF_AJOUTE = "VERSEMENT_JUSTIFICATIF_AJOUTE";
export const ACTION_JUSTIFICATIF_RETIRE = "VERSEMENT_JUSTIFICATIF_RETIRE";
const ACTIONS_RECEPTION = [
  "VERSEMENT_RECEPTION_SAISIE",
  "VERSEMENT_RECEPTION_MODIFIEE",
  ACTION_JUSTIFICATIF_AJOUTE,
  ACTION_JUSTIFICATIF_RETIRE,
];

export interface EngagementLu {
  id: string;
  format: DonneesEngagement["format"];
  libelleAutre: string | null;
  nature: NatureEngagement;
  montantPromisFcfa: number | null;
  description: string | null;
  valeurEstimeeFcfa: number | null;
}

export interface VersementLu {
  id: string;
  montantAttenduFcfa: number;
  datePrevue: string;
  etat: EtatVersement;
  /** Attendu, date prévue dépassée, rien de reçu. */
  enRetard: boolean;
  montantRecuFcfa: number | null;
  dateReception: string | null;
  moyen: MoyenVersement | null;
  /** Pièces jointes non retirées : seules à compter pour la validation. */
  justificatifs: PieceSponsorLue[];
  /** Un document de la bibliothèque est cité. Il ne vaut pas justificatif. */
  referencePresente: boolean;
  /** `null` : aucune référence, ou le compte ne voit pas le document. */
  reference: { id: string; titre: string } | null;
  recuSaisiPar: string | null;
  recuModifiePar: string | null;
  validePar: string | null;
  valideLe: string | null;
  annulePar: string | null;
  annuleLe: string | null;
  motifAnnulation: string | null;
  /** À rendre à `validerVersement` ou `annulerVersement` : état lu à l'écran. */
  empreinte?: string;
  permissions: {
    /** Échéance, réception et justificatifs. */
    modifiable: boolean;
    supprimable: boolean;
    /** Le compte peut valider ; il faut encore un justificatif. */
    validable: boolean;
    annulable: boolean;
  };
}

export interface SuiviEngagement {
  engagement: EngagementLu | null;
  versements: VersementLu[];
  totaux: TotauxSponsoring;
}

export async function lire(
  entrepriseId: string,
  profil: ProfilSponsoring,
): Promise<SuiviEngagement> {
  exiger(peutVoirSponsors(profil));
  await entrepriseExistante(db, entrepriseId);
  const engagement = await db.engagementSponsor.findUnique({
    where: { entrepriseId },
    select: {
      id: true,
      format: true,
      libelleAutre: true,
      nature: true,
      montantPromisFcfa: true,
      description: true,
      valeurEstimeeFcfa: true,
    },
  });
  const nom = { select: { nom: true } } as const;
  const lignes = await db.versementSponsor.findMany({
    where: { entrepriseId },
    orderBy: [{ datePrevue: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    include: {
      document: { select: { id: true, titre: true, ...CHAMPS_DROITS_DOCUMENT } },
      justificatifs: CHAMPS_PIECE_LUE,
      recuSaisiPar: nom,
      recuModifiePar: nom,
      validePar: nom,
      annulePar: nom,
    },
  });
  // Réceptions auxquelles ce compte a touché un jour, justificatifs compris : il ne les
  // validera pas.
  const touchees = new Set(
    (
      await db.journalAudit.findMany({
        where: {
          acteur: profil.id,
          action: { in: ACTIONS_RECEPTION },
          cible: { in: lignes.map(({ id }) => id) },
        },
        select: { cible: true },
      })
    ).map(({ cible }) => cible),
  );
  const jour = aujourdhui();
  const versements = lignes.map((v): VersementLu => {
    const etat = etatVersement(v);
    const { document } = v;
    return {
      id: v.id,
      montantAttenduFcfa: v.montantAttenduFcfa,
      datePrevue: v.datePrevue,
      etat,
      enRetard: etat === "ATTENDU" && v.datePrevue < jour,
      montantRecuFcfa: v.montantRecuFcfa,
      dateReception: v.dateReception,
      moyen: v.moyen,
      justificatifs: piecesLues(profil, v.justificatifs, { versement: v }),
      referencePresente: document !== null && document.supprimeLe === null,
      reference:
        document && peutVoirDocument(profil, document)
          ? { id: document.id, titre: document.titre }
          : null,
      recuSaisiPar: v.recuSaisiPar?.nom ?? null,
      recuModifiePar: v.recuModifiePar?.nom ?? null,
      validePar: v.validePar?.nom ?? null,
      valideLe: v.valideLe?.toISOString() ?? null,
      annulePar: v.annulePar?.nom ?? null,
      annuleLe: v.annuleLe?.toISOString() ?? null,
      motifAnnulation: v.motifAnnulation,
      empreinte: empreinteVersement(v),
      permissions: {
        modifiable: peutModifierVersement(profil, v),
        supprimable: peutSupprimerVersement(profil, v) && v.justificatifs.length === 0,
        validable: !touchees.has(v.id) && peutValiderVersement(profil, v),
        annulable: peutAnnulerVersement(profil, v),
      },
    };
  });
  return {
    engagement,
    versements,
    totaux: totaliser(engagement?.montantPromisFcfa ?? 0, lignes),
  };
}

function empreinteVersement(v: {
  updatedAt: Date;
  montantAttenduFcfa: number;
  datePrevue: string;
  montantRecuFcfa: number | null;
  dateReception: string | null;
  moyen: string | null;
  documentId: string | null;
  valideParId: string | null;
  annuleLe: Date | null;
  justificatifs: { id: string; retireeLe: Date | null }[];
}): string {
  return calculerEmpreinte([
    v.updatedAt,
    v.montantAttenduFcfa,
    v.datePrevue,
    v.montantRecuFcfa,
    v.dateReception,
    v.moyen,
    v.documentId,
    v.valideParId,
    v.annuleLe,
    v.justificatifs
      .filter((piece) => piece.retireeLe === null)
      .map(({ id }) => id)
      .sort(),
  ]);
}

/** Dans la transaction d'écriture. Sans empreinte fournie, aucun contrôle. */
async function exigerInchange(tx: Prisma.TransactionClient, id: string, lue?: string) {
  if (lue === undefined) return;
  const versement = await tx.versementSponsor.findUniqueOrThrow({
    where: { id },
    include: { justificatifs: { select: { id: true, retireeLe: true } } },
  });
  if (empreinteVersement(versement) !== lue) {
    throw new ErreurMetier(MESSAGES_VERSEMENT.MODIFIE);
  }
}

const versementsNonAnnules = (tx: Prisma.TransactionClient, entrepriseId: string) =>
  tx.versementSponsor.count({ where: { entrepriseId, annuleLe: null } });

export async function definir(
  donnees: DonneesEngagement,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  const { entrepriseId, format, nature } = donnees;
  const numeraire = nature === "NUMERAIRE";
  const champs = {
    format,
    nature,
    libelleAutre: format === "AUTRE" ? donnees.libelleAutre : null,
    montantPromisFcfa: numeraire ? donnees.montantPromisFcfa : null,
    description: numeraire ? null : donnees.description,
    valeurEstimeeFcfa: numeraire ? null : donnees.valeurEstimeeFcfa,
  };
  return db.$transaction(async (tx) => {
    await entrepriseExistante(tx, entrepriseId);
    if (!numeraire && (await versementsNonAnnules(tx, entrepriseId)) > 0) {
      throw new ErreurMetier(MESSAGES_VERSEMENT.VERSEMENTS_EXISTANTS, "nature");
    }
    const { id } = await tx.engagementSponsor.upsert({
      where: { entrepriseId },
      create: { entrepriseId, ...champs },
      update: champs,
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "SPONSOR_ENGAGEMENT_DEFINI", cible: id }, tx);
    return { id };
  });
}

export async function supprimer(
  entrepriseId: string,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const engagement = await tx.engagementSponsor.findUnique({
      where: { entrepriseId },
      select: { id: true },
    });
    if (!engagement) throw new ErreurMetier(MESSAGES_VERSEMENT.ENGAGEMENT_INTROUVABLE);
    if ((await versementsNonAnnules(tx, entrepriseId)) > 0) {
      throw new ErreurMetier(MESSAGES_VERSEMENT.VERSEMENTS_EXISTANTS);
    }
    const { id } = engagement;
    await tx.engagementSponsor.delete({ where: { id } });
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_ENGAGEMENT_SUPPRIME", cible: id },
      tx,
    );
    return { id };
  });
}

async function exigerNumeraire(tx: Prisma.TransactionClient, entrepriseId: string) {
  const engagement = await tx.engagementSponsor.findUnique({
    where: { entrepriseId },
    select: { nature: true },
  });
  if (engagement?.nature !== "NUMERAIRE") {
    throw new ErreurMetier(MESSAGES_VERSEMENT.NUMERAIRE_REQUIS);
  }
}

export async function planifier(
  donnees: { entrepriseId: string; montantAttenduFcfa: number; datePrevue: string },
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await entrepriseExistante(tx, donnees.entrepriseId);
    await exigerNumeraire(tx, donnees.entrepriseId);
    const { id } = await tx.versementSponsor.create({ data: donnees, select: { id: true } });
    await journaliser({ acteur: profil.id, action: "VERSEMENT_PLANIFIE", cible: id }, tx);
    return { id };
  });
}

async function relire(tx: Prisma.TransactionClient, profil: ProfilSponsoring, id: string) {
  return exigerVisible(
    await tx.versementSponsor.findUnique({
      where: { id },
      select: {
        ...CHAMPS_DROITS_VERSEMENT,
        entrepriseId: true,
        documentId: true,
      },
    }),
    () => peutVoirSponsors(profil),
    MESSAGES_VERSEMENT.INTROUVABLE,
  );
}

/** Nomme la raison quand l'état du versement interdit toute modification. */
export function exigerOuvert({
  valideParId,
  annuleLe,
}: {
  valideParId: unknown;
  annuleLe: unknown;
}) {
  if (annuleLe !== null) throw new ErreurMetier(MESSAGES_VERSEMENT.ANNULE);
  if (valideParId !== null) throw new ErreurMetier(MESSAGES_VERSEMENT.VALIDE);
}

export async function modifier(
  {
    id,
    montantAttenduFcfa,
    datePrevue,
  }: { id: string; montantAttenduFcfa?: number; datePrevue?: string },
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const versement = await relire(tx, profil, id);
    exigerOuvert(versement);
    exiger(peutModifierVersement(profil, versement));
    await tx.versementSponsor.update({ where: { id }, data: { montantAttenduFcfa, datePrevue } });
    await journaliser({ acteur: profil.id, action: "VERSEMENT_MODIFIE", cible: id }, tx);
    return { id };
  });
}

export async function supprimerVersement(
  id: string,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const versement = await relire(tx, profil, id);
    exigerOuvert(versement);
    exiger(peutSupprimerVersement(profil, versement));
    if ((await compterPieces(tx, { type: "versement", id }, { retirees: true })) > 0) {
      throw new ErreurMetier(MESSAGES_VERSEMENT.AVEC_JUSTIFICATIF);
    }
    await tx.versementSponsor.delete({ where: { id } });
    await journaliser({ acteur: profil.id, action: "VERSEMENT_SUPPRIME", cible: id }, tx);
    return { id };
  });
}

async function verifierReference(
  tx: Prisma.TransactionClient,
  profil: ProfilSponsoring,
  documentId: string,
): Promise<void> {
  const document = await tx.document.findUnique({
    where: { id: documentId },
    select: CHAMPS_DROITS_DOCUMENT,
  });
  if (!document || !peutReferencerDocument(profil, document)) {
    throw new ErreurMetier(MESSAGES_VERSEMENT.DOCUMENT_INTROUVABLE, "documentId");
  }
}

export async function saisirReception(
  {
    id,
    montantRecuFcfa,
    dateReception,
    moyen,
    documentId,
  }: {
    id: string;
    montantRecuFcfa: number;
    dateReception: string;
    moyen: MoyenVersement;
    documentId?: string | null;
  },
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const versement = await relire(tx, profil, id);
    exigerOuvert(versement);
    exiger(peutModifierVersement(profil, versement));
    await exigerNumeraire(tx, versement.entrepriseId);
    // Une référence conservée n'est pas revérifiée : un autre compte a pu la poser.
    if (documentId && documentId !== versement.documentId) {
      await verifierReference(tx, profil, documentId);
    }
    const premiere = versement.montantRecuFcfa === null;
    await tx.versementSponsor.update({
      where: { id },
      data: {
        montantRecuFcfa,
        dateReception,
        moyen,
        documentId,
        ...(premiere ? { recuSaisiParId: profil.id } : { recuModifieParId: profil.id }),
      },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: premiere ? "VERSEMENT_RECEPTION_SAISIE" : "VERSEMENT_RECEPTION_MODIFIEE",
        cible: id,
      },
      tx,
    );
    return { id };
  });
}

export async function valider(
  id: string,
  profil: ProfilSponsoring,
  empreinte?: string,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const versement = await relire(tx, profil, id);
    // Avant l'état : une seconde validation simultanée doit lire « modifié entre-temps ».
    await exigerInchange(tx, id, empreinte);
    exigerOuvert(versement);
    if (versement.montantRecuFcfa === null) {
      throw new ErreurMetier(MESSAGES_VERSEMENT.SANS_RECEPTION);
    }
    // La base ne garde que le dernier modificateur : le journal se souvient des autres.
    const aTouche = await tx.journalAudit.count({
      where: { acteur: profil.id, cible: id, action: { in: ACTIONS_RECEPTION } },
    });
    exiger(aTouche === 0 && peutValiderVersement(profil, versement), MESSAGES_VERSEMENT.AUTEUR);
    if ((await compterPieces(tx, { type: "versement", id })) === 0) {
      throw new ErreurMetier(MESSAGES_VERSEMENT.JUSTIFICATIF_OBLIGATOIRE);
    }
    await tx.versementSponsor.update({
      where: { id },
      data: { valideParId: profil.id, valideLe: new Date() },
    });
    await journaliser({ acteur: profil.id, action: "VERSEMENT_VALIDE", cible: id }, tx);
    return { id };
  });
}

export async function annuler(
  { id, motif, empreinte }: { id: string; motif: string; empreinte?: string },
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutVoirSponsors(profil));
  return db.$transaction(async (tx) => {
    const versement = await relire(tx, profil, id);
    if (versement.annuleLe !== null) throw new ErreurMetier(MESSAGES_VERSEMENT.ANNULE);
    exiger(peutAnnulerVersement(profil, versement));
    await exigerInchange(tx, id, empreinte);
    await tx.versementSponsor.update({
      where: { id },
      data: { annuleLe: new Date(), annuleParId: profil.id, motifAnnulation: motif },
    });
    await journaliser({ acteur: profil.id, action: "VERSEMENT_ANNULE", cible: id }, tx);
    return { id };
  });
}
