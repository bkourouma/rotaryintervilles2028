// Seul module qui change le statut d'un paiement, et celui d'un dossier ou d'un
// club à la suite d'un paiement ou d'une annulation.
//
//   Dossier   EN_ATTENTE_PAIEMENT -> PAIEMENT_A_VERIFIER -> PAYE
//             EN_ATTENTE_PAIEMENT -> PAYE
//             PAIEMENT_A_VERIFIER -> EN_ATTENTE_PAIEMENT (refus)
//             EN_ATTENTE_PAIEMENT | PAIEMENT_A_VERIFIER -> ANNULE (terminal)
//   Paiement  INITIE -> CONFIRME | A_VERIFIER | ECHOUE | ANNULE
//             A_VERIFIER -> CONFIRME | ECHOUE (décision du comité, définitive)
//             ECHOUE | ANNULE -> CONFIRME | A_VERIFIER (succès tardif du prestataire)
//
// Chaque fonction ouvre une transaction, prend d'abord le verrou d'écriture, relit
// l'état, puis n'écrit que par mises à jour conditionnelles.
import type { Paiement, Prisma } from "@/generated/prisma/client";
import { formatFCFA } from "@/lib/format";
import { envoyerConfirmationPaiement } from "@/server/courriels";
import { db } from "@/server/db";
import type { Cible } from "@/server/inscriptions/cible";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import type {
  MoyenPaiement,
  StatutDossier,
  StatutPaiement,
} from "@/server/validation/constantes";

import {
  DEVISE,
  type EtatTransaction,
  type PaiementOuvert,
  type PaymentProvider,
} from "./types";

type Tx = Prisma.TransactionClient;
export type CleCible = Pick<Cible, "genre" | "id">;

export const ACTEUR_PAYEUR = "payeur";
export const PAIEMENT_INTROUVABLE = "Ce paiement est introuvable.";
export const PAIEMENT_DEJA_TRAITE = "Ce paiement a déjà été traité.";
export const INSCRIPTION_DEJA_PAYEE =
  "Cette inscription est payée\u00A0: elle ne peut pas être annulée ici. Le remboursement doit d’abord être décidé par le comité.";
export const INSCRIPTION_DEJA_ANNULEE = "Cette inscription est déjà annulée.";
const ETAT_MODIFIE =
  "L’inscription vient d’être modifiée. Actualisez la page puis réessayez.";

/** Raison pour laquelle une inscription ne peut pas recevoir de paiement. */
export const REFUS_PAIEMENT: Record<
  Exclude<StatutDossier, "EN_ATTENTE_PAIEMENT">,
  string
> = {
  PAIEMENT_A_VERIFIER:
    "Un paiement est déjà en cours de vérification par le comité pour cette inscription.",
  PAYE: "Cette inscription est déjà payée.",
  ANNULE: "Cette inscription est annulée\u00A0: elle ne peut plus être payée.",
};

async function enTransaction<T>(travail: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(
    async (tx) => {
      // Un UPDATE sans ligne visée ne modifie rien mais réserve l'écriture SQLite :
      // les lectures qui suivent ne peuvent plus être périmées, même si un autre
      // processus écrit dans la base.
      await tx.paiement.updateMany({ where: { id: "" }, data: { updatedAt: new Date() } });
      return travail(tx);
    },
    { maxWait: 10_000, timeout: 10_000 },
  );
}

const lienVers = (cible: CleCible) =>
  cible.genre === "dossier" ? { dossierId: cible.id } : { inscriptionClubId: cible.id };

function cibleDe(paiement: Pick<Paiement, "id" | "dossierId" | "inscriptionClubId">): CleCible {
  if (paiement.dossierId) return { genre: "dossier", id: paiement.dossierId };
  if (paiement.inscriptionClubId) return { genre: "club", id: paiement.inscriptionClubId };
  throw new Error(`Paiement ${paiement.id} sans dossier ni club.`);
}

async function lireCible(tx: Tx, { genre, id }: CleCible): Promise<Cible> {
  if (genre === "dossier") {
    const d = await tx.dossierInscription.findUniqueOrThrow({ where: { id } });
    return {
      genre,
      id,
      reference: d.reference,
      email: d.payeurEmail,
      nom: d.payeurNom,
      prenoms: d.payeurPrenoms,
      telephone: d.payeurTelephone,
      montantFcfa: d.montantTotalFcfa,
      statut: d.statut,
    };
  }
  const c = await tx.inscriptionClub.findUniqueOrThrow({ where: { id } });
  return {
    genre,
    id,
    reference: c.reference,
    email: c.contactEmail,
    nom: c.contactNom,
    prenoms: c.contactPrenoms,
    telephone: c.contactTelephone,
    montantFcfa: c.montantFcfa,
    statut: c.statut,
  };
}

async function changerStatutCible(
  tx: Tx,
  { genre, id }: CleCible,
  depuis: StatutDossier[],
  vers: StatutDossier,
): Promise<void> {
  const where = { id, statut: { in: depuis } };
  const data = {
    statut: vers,
    ...(vers === "PAYE" && { payeLe: new Date() }),
    ...(vers === "ANNULE" && { annuleLe: new Date() }),
  };
  const { count } =
    genre === "dossier"
      ? await tx.dossierInscription.updateMany({ where, data })
      : await tx.inscriptionClub.updateMany({ where, data });
  if (count !== 1) throw new ErreurMetier(ETAT_MODIFIE);
}

async function changerStatutPaiement(
  tx: Tx,
  id: string,
  depuis: StatutPaiement[],
  data: Prisma.PaiementUpdateManyMutationInput & { statut: StatutPaiement },
): Promise<void> {
  const { count } = await tx.paiement.updateMany({
    where: { id, statut: { in: depuis } },
    data,
  });
  if (count !== 1) throw new ErreurMetier(PAIEMENT_DEJA_TRAITE);
}

/** Les paiements en ligne encore ouverts n'ont plus lieu d'être. */
async function annulerPaiementsInities(tx: Tx, cible: CleCible): Promise<void> {
  await tx.paiement.updateMany({
    where: { ...lienVers(cible), statut: "INITIE" },
    data: { statut: "ANNULE" },
  });
}

const estOuverte = (statut: StatutDossier) =>
  statut === "EN_ATTENTE_PAIEMENT" || statut === "PAIEMENT_A_VERIFIER";

/** À appeler APRÈS la validation de la transaction qui a soldé l'inscription. */
function prevenirPayeur(cible: Cible, montantFcfa: number): Promise<void> {
  const { reference, email, prenoms, nom } = cible;
  return envoyerConfirmationPaiement({ reference, email, prenoms, nom, montantFcfa });
}

// --- Paiement en ligne ---

/**
 * Renvoie le paiement en cours, ou en crée un. Au plus un paiement INITIE par
 * inscription : ceux d'un autre montant ou d'un autre prestataire sont annulés.
 */
export async function reserverPaiement(
  cle: CleCible,
  provider: PaymentProvider,
): Promise<{ cible: Cible; paiement: Paiement; nouveau: boolean }> {
  return enTransaction(async (tx) => {
    const cible = await lireCible(tx, cle);
    if (cible.statut !== "EN_ATTENTE_PAIEMENT") {
      throw new ErreurMetier(REFUS_PAIEMENT[cible.statut]);
    }

    const commun = {
      ...lienVers(cle),
      prestataire: provider.prestataire,
      montantFcfa: cible.montantFcfa,
    };
    const enCours = await tx.paiement.findFirst({
      where: { ...commun, statut: "INITIE" },
      orderBy: { createdAt: "desc" },
    });
    if (enCours) return { cible, paiement: enCours, nouveau: false };

    await annulerPaiementsInities(tx, cle);
    const paiement = await tx.paiement.create({
      data: { ...commun, transactionId: provider.genererTransactionId() },
    });
    await journaliser(
      {
        acteur: ACTEUR_PAYEUR,
        action: "PAIEMENT_INITIE",
        cible: cible.reference,
        details: `paiement ${paiement.id} (${provider.prestataire})\u00A0: ${formatFCFA(paiement.montantFcfa)}`,
      },
      tx,
    );
    return { cible, paiement, nouveau: true };
  });
}

/**
 * Enregistre l'adresse de paiement. Elle est conservée même si le paiement a été
 * annulé entre-temps, pour authentifier une éventuelle notification tardive.
 * Renvoie `false` si le payeur ne doit plus être envoyé vers ce paiement.
 */
export async function enregistrerOuverture(
  paiementId: string,
  ouverture: PaiementOuvert,
): Promise<boolean> {
  return enTransaction(async (tx) => {
    const paiement = await tx.paiement.update({
      where: { id: paiementId },
      data: ouverture,
    });
    return paiement.statut === "INITIE";
  });
}

/** INITIE -> ECHOUE ; sans effet dans tout autre état. Le motif est lu par le payeur. */
export async function enregistrerEchec(
  paiementId: string,
  acteur: string,
  motif: string,
): Promise<void> {
  await enTransaction(async (tx) => {
    const { count } = await tx.paiement.updateMany({
      where: { id: paiementId, statut: "INITIE" },
      data: { statut: "ECHOUE", motifRefus: motif },
    });
    if (count === 0) return;
    const paiement = await tx.paiement.findUniqueOrThrow({ where: { id: paiementId } });
    const cible = await lireCible(tx, cibleDe(paiement));
    await journaliser(
      {
        acteur,
        action: "PAIEMENT_ECHOUE",
        cible: cible.reference,
        details: `paiement ${paiementId}\u00A0: ${motif}`,
      },
      tx,
    );
  });
}

/** Au-delà, l'annonce n'est pas plausible (et approche la limite d'un entier en base). */
const MONTANT_RECU_MAX_FCFA = 100_000_000;
export const MOTIF_DECLARATION = "Paiement déclaré par le payeur, à rapprocher du relevé.";

type Succes = Extract<EtatTransaction, { etat: "REUSSIE" }>;

/**
 * Montant annoncé par le prestataire, s'il est exploitable. Une devise absente
 * vaut celle de l'ouverture (XOF) ; toute autre devise écarte le montant.
 */
function montantRecu({ montantFcfa, devise }: Succes): number | null {
  if (devise !== null && devise !== DEVISE) return null;
  return montantFcfa !== null &&
    Number.isInteger(montantFcfa) &&
    montantFcfa > 0 &&
    montantFcfa <= MONTANT_RECU_MAX_FCFA
    ? montantFcfa
    : null;
}

const enPhrase = (raisons: string[]) => {
  const texte = raisons.join("\u00A0; ");
  return `${texte.charAt(0).toUpperCase()}${texte.slice(1)}.`;
};

function raisonsDeVerifier(
  paiement: Paiement,
  cible: Cible,
  succes: Succes,
  accepterSansMontant: boolean,
): string[] {
  const raisons: string[] = [];
  if (paiement.statut === "ANNULE") raisons.push("paiement annulé avant sa confirmation");
  if (cible.statut === "ANNULE") raisons.push("inscription annulée");
  if (cible.statut === "PAYE") raisons.push("inscription déjà payée");
  if (paiement.montantFcfa !== cible.montantFcfa) {
    raisons.push(
      `paiement de ${formatFCFA(paiement.montantFcfa)} pour un total actuel de ${formatFCFA(cible.montantFcfa)}`,
    );
  }
  if (succes.montantFcfa === null) {
    if (!accepterSansMontant) raisons.push("montant non communiqué par le prestataire");
  } else if (succes.montantFcfa !== paiement.montantFcfa) {
    const recu = montantRecu(succes);
    raisons.push(
      recu === null
        ? "montant communiqué par le prestataire inexploitable"
        : `montant encaissé ${formatFCFA(recu)} au lieu de ${formatFCFA(paiement.montantFcfa)}`,
    );
  }
  if (succes.devise !== null && succes.devise !== DEVISE) {
    raisons.push(`devise inattendue ${succes.devise.slice(0, 10)}`);
  }
  return raisons;
}

/**
 * Succès attesté par le prestataire. Solde l'inscription si tout concorde ; sinon
 * le paiement passe A_VERIFIER, pour ne jamais perdre la trace d'une somme
 * encaissée. Rejouer l'appel ne change rien et n'envoie aucun autre courriel.
 */
export async function enregistrerSucces(
  paiementId: string,
  acteur: string,
  succes: Succes,
  accepterSansMontant = false,
): Promise<StatutPaiement> {
  const issue = await enTransaction(async (tx) => {
    const paiement = await tx.paiement.findUniqueOrThrow({ where: { id: paiementId } });
    const recu = montantRecu(succes);
    // Notification rejouée : seul un montant jusque-là inconnu est ajouté, et
    // jamais sur un paiement que le comité a tranché.
    if (
      paiement.statut === "A_VERIFIER" &&
      paiement.validePar === null &&
      paiement.montantRecuFcfa === null &&
      recu !== null
    ) {
      const annonce = `montant annoncé ensuite par le prestataire\u00A0: ${formatFCFA(recu)}`;
      await tx.paiement.updateMany({
        where: { id: paiementId, statut: "A_VERIFIER", validePar: null },
        data: {
          montantRecuFcfa: recu,
          motifVerification: [paiement.motifVerification, enPhrase([annonce])]
            .filter(Boolean)
            .join(" "),
        },
      });
      const { reference } = await lireCible(tx, cibleDe(paiement));
      await journaliser(
        {
          acteur,
          action: "PAIEMENT_MONTANT_RECU",
          cible: reference,
          details: `paiement ${paiementId}\u00A0: ${annonce}`,
        },
        tx,
      );
      return { statut: paiement.statut };
    }
    // `validePar` : le comité a tranché, sa décision prime.
    if (
      paiement.statut === "CONFIRME" ||
      paiement.statut === "A_VERIFIER" ||
      paiement.validePar !== null
    ) {
      return { statut: paiement.statut };
    }

    const cible = await lireCible(tx, cibleDe(paiement));
    const raisons = raisonsDeVerifier(paiement, cible, succes, accepterSansMontant);
    const attestation = {
      referencePrestataire: succes.referencePrestataire ?? paiement.referencePrestataire,
      motifRefus: null,
      montantRecuFcfa: recu,
    };

    if (raisons.length > 0) {
      await changerStatutPaiement(tx, paiementId, [paiement.statut], {
        ...attestation,
        statut: "A_VERIFIER",
        motifVerification: enPhrase(raisons),
      });
      // Évite que le payeur règle une seconde fois.
      if (cible.statut === "EN_ATTENTE_PAIEMENT") {
        await changerStatutCible(tx, cible, [cible.statut], "PAIEMENT_A_VERIFIER");
      }
      await journaliser(
        {
          acteur,
          action: "PAIEMENT_ENCAISSE_A_VERIFIER",
          cible: cible.reference,
          details: `paiement ${paiementId}\u00A0: ${raisons.join("\u00A0; ")}`,
        },
        tx,
      );
      return { statut: "A_VERIFIER" as const };
    }

    await changerStatutPaiement(tx, paiementId, [paiement.statut], {
      ...attestation,
      statut: "CONFIRME",
      confirmeLe: new Date(),
    });
    await changerStatutCible(tx, cible, [cible.statut], "PAYE");
    await annulerPaiementsInities(tx, cible);
    await journaliser(
      {
        acteur,
        action: "PAIEMENT_CONFIRME",
        cible: cible.reference,
        details: `paiement ${paiementId}\u00A0: ${formatFCFA(paiement.montantFcfa)}`,
      },
      tx,
    );
    return {
      statut: "CONFIRME" as const,
      soldee: { cible, montantFcfa: paiement.montantFcfa },
    };
  });

  if (issue.soldee) await prevenirPayeur(issue.soldee.cible, issue.soldee.montantFcfa);
  return issue.statut;
}

// --- Paiement déclaré ---

export async function enregistrerDeclaration(
  cle: CleCible,
  declaration: {
    transactionId: string;
    moyen: MoyenPaiement;
    referenceTransaction: string;
  },
): Promise<Cible> {
  const { transactionId, moyen, referenceTransaction } = declaration;
  return enTransaction(async (tx) => {
    const cible = await lireCible(tx, cle);
    if (cible.statut !== "EN_ATTENTE_PAIEMENT") {
      throw new ErreurMetier(REFUS_PAIEMENT[cible.statut]);
    }
    // Un même versement peut couvrir plusieurs inscriptions : signalé, pas refusé.
    const memeReference = await tx.paiement.count({
      where: { referenceDeclaree: referenceTransaction, statut: { not: "ECHOUE" } },
    });
    const paiement = await tx.paiement.create({
      data: {
        ...lienVers(cle),
        prestataire: "DECLARE",
        statut: "A_VERIFIER",
        montantFcfa: cible.montantFcfa,
        transactionId,
        moyen,
        referenceDeclaree: referenceTransaction,
        motifVerification:
          memeReference > 0
            ? `${MOTIF_DECLARATION} Référence déjà déclarée pour ${memeReference} autre(s) paiement(s).`
            : MOTIF_DECLARATION,
      },
    });
    await changerStatutCible(tx, cle, ["EN_ATTENTE_PAIEMENT"], "PAIEMENT_A_VERIFIER");
    await journaliser(
      {
        acteur: ACTEUR_PAYEUR,
        action: "PAIEMENT_DECLARE",
        cible: cible.reference,
        details:
          `paiement ${paiement.id}\u00A0: ${formatFCFA(paiement.montantFcfa)}, ${moyen}` +
          (memeReference > 0
            ? `\u00A0; ATTENTION, référence déjà déclarée pour ${memeReference} autre(s) paiement(s)`
            : ""),
      },
      tx,
    );
    return { ...cible, statut: "PAIEMENT_A_VERIFIER" };
  });
}

// --- Décisions du comité ---

async function lirePaiementAVerifier(tx: Tx, id: string) {
  const paiement = await tx.paiement.findUnique({ where: { id } });
  if (!paiement) throw new ErreurMetier(PAIEMENT_INTROUVABLE);
  if (paiement.statut !== "A_VERIFIER") throw new ErreurMetier(PAIEMENT_DEJA_TRAITE);
  return { paiement, cible: await lireCible(tx, cibleDe(paiement)) };
}

export async function validerPaiement(
  paiementId: string,
  acteur: string,
): Promise<{ reference: string }> {
  const { cible, montantFcfa, soldee } = await enTransaction(async (tx) => {
    const { paiement, cible } = await lirePaiementAVerifier(tx, paiementId);
    const { montantFcfa } = paiement;
    const ouverte = estOuverte(cible.statut);
    if (ouverte && montantFcfa < cible.montantFcfa) {
      throw new ErreurMetier(
        `Ce paiement de ${formatFCFA(montantFcfa)} ne couvre pas le total dû de ${formatFCFA(cible.montantFcfa)}\u00A0: il ne peut pas être validé en l’état.`,
      );
    }

    const recu = paiement.montantRecuFcfa;
    if (ouverte && recu !== null && recu < cible.montantFcfa) {
      throw new ErreurMetier(
        `Le prestataire n’a annoncé que ${formatFCFA(recu)} reçus pour un total dû de ${formatFCFA(cible.montantFcfa)}\u00A0: ce paiement ne peut pas être validé en l’état.`,
      );
    }
    const encaisse = recu ?? montantFcfa;

    const maintenant = new Date();
    await changerStatutPaiement(tx, paiementId, ["A_VERIFIER"], {
      statut: "CONFIRME",
      confirmeLe: maintenant,
      valideLe: maintenant,
      validePar: acteur,
    });
    if (ouverte) {
      await changerStatutCible(tx, cible, [cible.statut], "PAYE");
      await annulerPaiementsInities(tx, cible);
    }

    // La somme est encaissée même si l'inscription n'en a plus besoin.
    let suite = "";
    if (cible.statut === "PAYE") suite = "\u00A0; inscription déjà payée, remboursement à étudier";
    else if (cible.statut === "ANNULE") suite = "\u00A0; inscription annulée, remboursement à étudier";
    else if (encaisse > cible.montantFcfa) {
      suite = `\u00A0; trop-perçu de ${formatFCFA(encaisse - cible.montantFcfa)}`;
    }
    await journaliser(
      {
        acteur,
        action: "PAIEMENT_VALIDE",
        cible: cible.reference,
        details: `paiement ${paiementId}\u00A0: ${formatFCFA(encaisse)}${suite}`,
      },
      tx,
    );
    return { cible, montantFcfa, soldee: ouverte };
  });

  if (soldee) await prevenirPayeur(cible, montantFcfa);
  return { reference: cible.reference };
}

export async function refuserPaiement(
  paiementId: string,
  acteur: string,
  motif?: string,
): Promise<{ reference: string }> {
  return enTransaction(async (tx) => {
    const { cible } = await lirePaiementAVerifier(tx, paiementId);
    await changerStatutPaiement(tx, paiementId, ["A_VERIFIER"], {
      statut: "ECHOUE",
      motifRefus: motif ?? null,
      valideLe: new Date(),
      validePar: acteur,
    });
    const autres = await tx.paiement.count({
      where: { ...lienVers(cible), statut: "A_VERIFIER" },
    });
    if (cible.statut === "PAIEMENT_A_VERIFIER" && autres === 0) {
      await changerStatutCible(tx, cible, ["PAIEMENT_A_VERIFIER"], "EN_ATTENTE_PAIEMENT");
    }
    await journaliser(
      {
        acteur,
        action: "PAIEMENT_REFUSE",
        cible: cible.reference,
        details: `paiement ${paiementId}${motif ? `\u00A0: ${motif}` : ""}`,
      },
      tx,
    );
    return { reference: cible.reference };
  });
}

/** Les paiements A_VERIFIER le restent : une somme a pu être versée. */
export async function annuler(
  cle: CleCible,
  acteur: string,
  motif?: string,
): Promise<{ reference: string }> {
  return enTransaction(async (tx) => {
    const cible = await lireCible(tx, cle);
    if (cible.statut === "PAYE") throw new ErreurMetier(INSCRIPTION_DEJA_PAYEE);
    if (cible.statut === "ANNULE") throw new ErreurMetier(INSCRIPTION_DEJA_ANNULEE);

    await changerStatutCible(tx, cle, [cible.statut], "ANNULE");
    await annulerPaiementsInities(tx, cle);
    const aVerifier = await tx.paiement.count({
      where: { ...lienVers(cle), statut: "A_VERIFIER" },
    });
    const details = [
      motif,
      aVerifier > 0 && `${aVerifier} paiement(s) restant à vérifier`,
    ].filter(Boolean);
    await journaliser(
      {
        acteur,
        action: "INSCRIPTION_ANNULEE",
        cible: cible.reference,
        details: details.length > 0 ? details.join("\u00A0; ") : undefined,
      },
      tx,
    );
    return { reference: cible.reference };
  });
}
