// File d'envoi (e-mail et WhatsApp par API). Au plus une fois : chaque ligne est réservée par
// un jeton juste avant son envoi, et une réservation restée sans issue n'est jamais renvoyée
// automatiquement. Aucun envoi dans une transaction.
import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { obtenirMailer } from "@/server/courriels";
import { natureErreurSmtp, type NatureEchec } from "@/server/courriels/smtp";
import { db } from "@/server/db";

import { courrielPossible } from "../campagnes/figer";
import { paiementPlusAttendu } from "../campagnes/paiement";
import { refusAvantEnvoi } from "../campagnes/refus";
import { preparerMessage } from "../campagnes/rendu";
import { ErreurWhatsApp, obtenirWhatsApp } from "../whatsapp";

export const TAILLE_LOT_DEFAUT = 20;
export const TAILLE_LOT_MAX = 100;
export const TENTATIVES_MAX = 3;
/** Attente après la première, puis la deuxième tentative. */
export const DELAIS_REPRISE_MS = [5 * 60_000, 30 * 60_000];
export const DUREE_RESERVATION_MS = 10 * 60_000;
/** Début de `erreur` quand le message est peut-être parti. */
export const ISSUE_INCONNUE = "ISSUE_INCONNUE";

export interface BilanFile {
  traites: number;
  envoyes: number;
  /** Échecs temporaires, à retenter. */
  reportes: number;
  echecs: number;
  ecartes: number;
  /** Réservations périmées passées en échec « issue inconnue ». */
  expirees: number;
}

export function tailleLot(): number {
  const saisie = Number(process.env.COMMUNICATION_TAILLE_LOT?.trim() || TAILLE_LOT_DEFAUT);
  if (!Number.isInteger(saisie)) return TAILLE_LOT_DEFAUT;
  return Math.min(TAILLE_LOT_MAX, Math.max(1, saisie));
}

/** Termine les campagnes en cours qui n'ont plus rien à envoyer. */
export async function terminerCampagnes(
  campagneId?: string,
  client: Pick<Prisma.TransactionClient, "campagne"> = db,
): Promise<void> {
  await client.campagne.updateMany({
    where: {
      ...(campagneId && { id: campagneId }),
      statut: "EN_COURS",
      destinataires: { none: { statut: { in: ["EN_ATTENTE", "A_ENVOYER"] } } },
    },
    data: { statut: "TERMINEE", termineeLe: new Date() },
  });
}

/**
 * Une campagne annulée ne garde aucune ligne en attente : celles qui étaient réservées à
 * l'annulation passent `ANNULE` dès qu'elles sont libres. À appeler APRÈS la libération :
 * une annulation simultanée est ainsi vue ici, ou voit elle-même la ligne libre.
 */
async function solderAnnulees(id?: string): Promise<void> {
  await db.destinataireCampagne.updateMany({
    where: { id, statut: "EN_ATTENTE", reservation: null, campagne: { statut: "ANNULEE" } },
    data: { statut: "ANNULE", prochaineTentativeLe: null },
  });
}

async function expirerReservations(): Promise<number> {
  const perimee = {
    statut: "EN_ATTENTE",
    reservation: { not: null },
    reserveeLe: { lt: new Date(Date.now() - DUREE_RESERVATION_MS) },
  } satisfies Prisma.DestinataireCampagneWhereInput;
  const issue = { erreur: ISSUE_INCONNUE, reservation: null, reserveeLe: null };
  // Campagne annulée : `ANNULE`, en gardant la trace que le message est peut-être parti.
  const annulees = await db.destinataireCampagne.updateMany({
    where: { ...perimee, campagne: { statut: "ANNULEE" } },
    data: { ...issue, statut: "ANNULE" },
  });
  const { count } = await db.destinataireCampagne.updateMany({
    where: perimee,
    data: { ...issue, statut: "ECHEC" },
  });
  await solderAnnulees();
  return annulees.count + count;
}

const prete = (maintenant: Date) =>
  ({
    statut: "EN_ATTENTE",
    reservation: null,
    OR: [{ prochaineTentativeLe: null }, { prochaineTentativeLe: { lte: maintenant } }],
  }) satisfies Prisma.DestinataireCampagneWhereInput;

/** Un canal indisponible garde ses lignes en attente. */
function campagnesEnvoyables(): Prisma.CampagneWhereInput {
  const canaux: Prisma.CampagneWhereInput[] = [];
  if (courrielPossible()) canaux.push({ canal: "EMAIL" });
  if (obtenirWhatsApp()) canaux.push({ canal: "WHATSAPP", modeWhatsApp: "API" });
  return { statut: "EN_COURS", OR: canaux };
}

function classer(erreur: unknown): { nature: NatureEchec; code: string } {
  if (erreur instanceof ErreurWhatsApp) {
    // L'adaptateur classe DEFINITIVE ce qui est peut-être parti, et le dit dans son code.
    const nature = erreur.code.startsWith(ISSUE_INCONNUE) ? "INCONNUE" : erreur.nature;
    return { nature, code: erreur.code };
  }
  return natureErreurSmtp(erreur);
}

type Issue = "envoyes" | "reportes" | "echecs" | "ecartes";

async function traiterLigne(id: string, jeton: string): Promise<Issue> {
  const ligne = await db.destinataireCampagne.findUniqueOrThrow({
    where: { id },
    include: { campagne: true },
  });
  const { campagne, email, telephone } = ligne;
  const liberee = { reservation: null, reserveeLe: null };
  const tentatives = ligne.tentatives + 1;

  async function echouer(nature: NatureEchec, code: string): Promise<Issue> {
    const reprise = nature === "TEMPORAIRE" && tentatives < TENTATIVES_MAX;
    await db.destinataireCampagne.updateMany({
      where: { id, reservation: jeton },
      data: {
        ...liberee,
        tentatives,
        statut: reprise ? "EN_ATTENTE" : "ECHEC",
        prochaineTentativeLe: reprise
          ? new Date(Date.now() + DELAIS_REPRISE_MS[tentatives - 1])
          : null,
        erreur:
          nature === "INCONNUE" && !code.startsWith(ISSUE_INCONNUE)
            ? `${ISSUE_INCONNUE}:${code}`
            : code,
      },
    });
    if (reprise) await solderAnnulees(id);
    return reprise ? "reportes" : "echecs";
  }

  let envoyer: () => Promise<{ identifiant?: string }>;
  try {
    const refus = await refusAvantEnvoi(campagne, ligne);
    if (refus) {
      await db.destinataireCampagne.updateMany({
        where: { id, reservation: jeton },
        data: { ...liberee, statut: "ECARTE", motifEcart: refus },
      });
      return "ecartes";
    }
    const rendu = await preparerMessage(campagne, ligne);
    // Relu en dernier, juste avant l'envoi.
    if (!rendu.ok || (await paiementPlusAttendu(campagne, ligne.variables))) {
      await db.destinataireCampagne.updateMany({
        where: { id, reservation: jeton },
        data: { ...liberee, statut: "ECARTE", motifEcart: "DONNEE_MANQUANTE" },
      });
      return "ecartes";
    }
    if (campagne.canal === "EMAIL") {
      envoyer = async () => {
        await obtenirMailer().envoyer({
          type: "campagne",
          a: email!,
          sujet: rendu.objet ?? "",
          texte: rendu.texte,
        });
        return {};
      };
    } else {
      envoyer = () =>
        obtenirWhatsApp()!.envoyerModele({
          destinataire: telephone!,
          modele: campagne.modeleMetaNom!,
          langue: campagne.modeleMetaLangue!,
          parametres: rendu.parametres,
        });
    }
  } catch {
    // Rien n'est encore parti.
    return echouer("TEMPORAIRE", "PREPARATION");
  }

  let identifiant: string | undefined;
  try {
    ({ identifiant } = await envoyer());
  } catch (erreur) {
    const { nature, code } = classer(erreur);
    return echouer(nature, code);
  }
  // Sans condition sur le jeton : le message est parti, même si la réservation a expiré.
  await db.destinataireCampagne.update({
    where: { id },
    data: {
      ...liberee,
      tentatives,
      statut: "ENVOYE",
      envoyeLe: new Date(),
      prochaineTentativeLe: null,
      erreur: null,
      identifiantExterne: identifiant ?? null,
    },
  });
  return "envoyes";
}

/**
 * Traite au plus un lot, de toutes les campagnes ou d'une seule. Passé `dureeMaxMs`, plus
 * aucune nouvelle ligne n'est prise.
 */
export async function traiterFile({
  campagneId,
  dureeMaxMs = Infinity,
}: { campagneId?: string; dureeMaxMs?: number } = {}): Promise<BilanFile> {
  const echeance = Date.now() + dureeMaxMs;
  const bilan: BilanFile = {
    traites: 0,
    envoyes: 0,
    reportes: 0,
    echecs: 0,
    ecartes: 0,
    expirees: await expirerReservations(),
  };
  const maintenant = new Date();
  const campagne = campagnesEnvoyables();
  const candidates = await db.destinataireCampagne.findMany({
    where: { ...prete(maintenant), campagneId, campagne },
    orderBy: [{ prochaineTentativeLe: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: tailleLot(),
    select: { id: true },
  });
  for (const { id } of candidates) {
    if (Date.now() >= echeance) break;
    const jeton = randomUUID();
    // Gardée : ligne encore libre et campagne toujours en cours, juste avant l'envoi.
    const { count } = await db.destinataireCampagne.updateMany({
      where: { ...prete(maintenant), id, campagne: { statut: "EN_COURS" } },
      data: { reservation: jeton, reserveeLe: new Date() },
    });
    if (count === 0) continue;
    bilan.traites += 1;
    bilan[await traiterLigne(id, jeton)] += 1;
  }
  await terminerCampagnes(campagneId);
  return bilan;
}
