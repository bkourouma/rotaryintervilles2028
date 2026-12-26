// Lancement, planification, annulation et reprise des échecs.
import type { Campagne, Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger, exigerVisible } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";

import { peutGererCampagne, peutVoirCampagne, type Profil } from "../droits";
import { ISSUE_INCONNUE, traiterFile, type BilanFile } from "../file";
import { calculerLignes, DELAI_FIGEAGE, verifierCanal, verifierContenu } from "./figer";
import { MESSAGES_CAMPAGNE } from "./messages";

/** Temps au-delà duquel le lancement ne prend plus de ligne : la file continue ensuite. */
export const DUREE_PREMIER_LOT_MS = 10_000;

/** Campagne relue en base, que le compte doit voir et gérer. */
export async function campagneGeree(
  id: string,
  profil: Profil,
  client: Pick<Prisma.TransactionClient, "campagne"> = db,
): Promise<Campagne> {
  const campagne = exigerVisible(
    await client.campagne.findUnique({ where: { id } }),
    (c) => peutVoirCampagne(profil, c),
    MESSAGES_CAMPAGNE.INTROUVABLE,
  );
  exiger(peutGererCampagne(profil, campagne));
  return campagne;
}

/**
 * Un modèle approuvé par Meta ne transmet que ses paramètres : la mention de désabonnement
 * ajoutée d'office au texte n'arriverait pas.
 */
function verifierDesabonnementMeta({ canal, modeWhatsApp, categorie, corps }: Campagne): void {
  if (
    canal === "WHATSAPP" &&
    modeWhatsApp === "API" &&
    categorie === "INFORMATION" &&
    !/\{\{\s*lienDesabonnement\s*\}\}/.test(corps)
  ) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.LIEN_DESABONNEMENT_META, "corps");
  }
}

/** `attendue` : celle de l'aperçu que l'auteur a vu ; absente : aucun contrôle. */
function verifierEmpreinte(attendue: string | undefined, actuelle: string): void {
  if (attendue !== undefined && attendue !== actuelle) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.APERCU_PERIME);
  }
}

/** Passage de statut gardé, puis lignes créées dans la même transaction. */
async function figer(
  campagne: Campagne,
  depuis: "BROUILLON" | "PLANIFIEE",
  acteur: string,
  tx: Prisma.TransactionClient,
  attendue?: string,
) {
  const { count } = await tx.campagne.updateMany({
    where: { id: campagne.id, statut: depuis },
    data: { statut: "EN_COURS", lanceeLe: new Date() },
  });
  if (count === 0) throw new ErreurMetier(MESSAGES_CAMPAGNE.PAS_BROUILLON);
  verifierContenu(campagne);
  verifierDesabonnementMeta(campagne);
  const { lignes, destinataires, ecartes, empreinte } = await calculerLignes(campagne, tx);
  // Le refus annule la transaction, passage de statut compris.
  verifierEmpreinte(attendue, empreinte);
  await tx.destinataireCampagne.createMany({ data: lignes });
  await journaliser(
    {
      acteur,
      action: "CAMPAGNE_LANCEE",
      cible: campagne.id,
      details: `${destinataires} destinataire(s), ${ecartes} écarté(s)`,
    },
    tx,
  );
  return { destinataires, ecartes };
}

export interface Lancement {
  statut: "PLANIFIEE" | "EN_COURS" | "TERMINEE";
  destinataires: number;
  ecartes: number;
}

export async function lancer(
  {
    campagneId,
    planifieeLe,
    empreinte,
  }: { campagneId: string; planifieeLe?: Date; empreinte?: string },
  profil: Profil,
): Promise<Lancement> {
  if (planifieeLe && planifieeLe.getTime() <= Date.now()) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.DATE_PASSEE, "planifieeLe");
  }
  const comptes = await db.$transaction(async (tx) => {
    const campagne = await campagneGeree(campagneId, profil, tx);
    if (campagne.statut !== "BROUILLON") {
      throw new ErreurMetier(MESSAGES_CAMPAGNE.PAS_BROUILLON);
    }
    if (!planifieeLe) return figer(campagne, "BROUILLON", profil.id, tx, empreinte);

    verifierContenu(campagne);
    verifierDesabonnementMeta(campagne);
    // Calcul à blanc : l'audience définitive sera figée à l'échéance.
    const calcul = await calculerLignes(campagne, tx);
    verifierEmpreinte(empreinte, calcul.empreinte);
    const { destinataires, ecartes } = calcul;
    const { count } = await tx.campagne.updateMany({
      where: { id: campagneId, statut: "BROUILLON" },
      data: { statut: "PLANIFIEE", planifieeLe },
    });
    if (count === 0) throw new ErreurMetier(MESSAGES_CAMPAGNE.PAS_BROUILLON);
    await journaliser(
      {
        acteur: profil.id,
        action: "CAMPAGNE_PLANIFIEE",
        cible: campagneId,
        details: `${destinataires} destinataire(s) prévus`,
      },
      tx,
    );
    return { destinataires, ecartes };
  }, DELAI_FIGEAGE);

  if (planifieeLe) return { statut: "PLANIFIEE", ...comptes };
  try {
    await traiterFile({ campagneId, dureeMaxMs: DUREE_PREMIER_LOT_MS });
  } catch (erreur) {
    // La campagne est lancée : la file reprendra.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[campagnes] premier lot interrompu : ${type}`);
  }
  const { statut } = await db.campagne.findUniqueOrThrow({
    where: { id: campagneId },
    select: { statut: true },
  });
  return { statut: statut === "TERMINEE" ? "TERMINEE" : "EN_COURS", ...comptes };
}

async function annulerPlanifiee(
  campagne: { id: string; auteurId: string },
  motif: string,
  client: Pick<Prisma.TransactionClient, "campagne" | "journalAudit">,
): Promise<boolean> {
  const { count } = await client.campagne.updateMany({
    where: { id: campagne.id, statut: "PLANIFIEE" },
    data: { statut: "ANNULEE", annuleeLe: new Date(), motifAnnulation: motif },
  });
  if (count === 0) return false;
  await journaliser(
    { acteur: campagne.auteurId, action: "CAMPAGNE_ANNULEE_AUTOMATIQUEMENT", cible: campagne.id },
    client,
  );
  return true;
}

/**
 * Lance les planifiées échues. L'auteur doit être encore actif et habilité ; sinon, ou si
 * l'envoi n'est plus possible, la campagne est annulée avec son motif et rien ne part.
 */
export async function lancerPlanifiees(): Promise<{ lancees: number; annulees: number }> {
  const echues = await db.campagne.findMany({
    where: { statut: "PLANIFIEE", planifieeLe: { lte: new Date() } },
    orderBy: [{ planifieeLe: "asc" }, { id: "asc" }],
    select: { id: true, auteurId: true },
  });
  const bilan = { lancees: 0, annulees: 0 };
  for (const echue of echues) {
    try {
      const issue = await db.$transaction(async (tx) => {
        const campagne = await tx.campagne.findUnique({ where: { id: echue.id } });
        // Prise entre-temps par un autre traitement.
        if (campagne?.statut !== "PLANIFIEE") return null;
        const auteur = await chargerProfil(campagne.auteurId, tx);
        if (!auteur?.actif || !peutGererCampagne(auteur, campagne)) {
          await annulerPlanifiee(campagne, MESSAGES_CAMPAGNE.AUTEUR_SANS_DROIT, tx);
          return "annulees" as const;
        }
        await figer(campagne, "PLANIFIEE", auteur.id, tx);
        return "lancees" as const;
      }, DELAI_FIGEAGE);
      if (issue) bilan[issue] += 1;
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        if (await annulerPlanifiee(echue, erreur.message, db)) bilan.annulees += 1;
      } else {
        // Reste planifiée : le prochain passage réessaiera.
        const type = erreur instanceof Error ? erreur.name : typeof erreur;
        console.error(`[campagnes] lancement planifié interrompu : ${type}`);
      }
    }
  }
  return bilan;
}

/** Passage complet de la route : planifiées échues, puis un lot. */
export async function executerFile(): Promise<BilanFile & { lancees: number; annulees: number }> {
  const planifiees = await lancerPlanifiees();
  return { ...planifiees, ...(await traiterFile()) };
}

export function annuler(
  { campagneId, motif }: { campagneId: string; motif?: string },
  profil: Profil,
): Promise<object> {
  return db.$transaction(async (tx) => {
    await campagneGeree(campagneId, profil, tx);
    const { count } = await tx.campagne.updateMany({
      where: { id: campagneId, statut: { in: ["BROUILLON", "PLANIFIEE", "EN_COURS"] } },
      data: {
        statut: "ANNULEE",
        annuleeLe: new Date(),
        annuleeParId: profil.id,
        motifAnnulation: motif ?? null,
      },
    });
    if (count === 0) throw new ErreurMetier(MESSAGES_CAMPAGNE.NON_ANNULABLE);
    // Une ligne réservée est en cours d'envoi : la file la solde (voir `file/index.ts`).
    const { count: restants } = await tx.destinataireCampagne.updateMany({
      where: { campagneId, statut: { in: ["EN_ATTENTE", "A_ENVOYER"] }, reservation: null },
      data: { statut: "ANNULE", prochaineTentativeLe: null },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "CAMPAGNE_ANNULEE",
        cible: campagneId,
        details: `${restants} message(s) non envoyé(s)`,
      },
      tx,
    );
    return {};
  });
}

export async function reprendreEchecs(
  { campagneId, inclureIssuesInconnues }: { campagneId: string; inclureIssuesInconnues: boolean },
  profil: Profil,
): Promise<{ repris: number }> {
  return db.$transaction(async (tx) => {
    const campagne = await campagneGeree(campagneId, profil, tx);
    if (campagne.statut !== "EN_COURS" && campagne.statut !== "TERMINEE") {
      throw new ErreurMetier(MESSAGES_CAMPAGNE.REPRISE_IMPOSSIBLE);
    }
    verifierCanal(campagne);
    // Par lien, un échec est un numéro signalé injoignable : rien ne saurait le renvoyer.
    if (campagne.modeWhatsApp === "LIEN") return { repris: 0 };
    const { count } = await tx.destinataireCampagne.updateMany({
      where: {
        campagneId,
        statut: "ECHEC",
        ...(!inclureIssuesInconnues && {
          OR: [{ erreur: null }, { NOT: { erreur: { startsWith: ISSUE_INCONNUE } } }],
        }),
      },
      data: {
        statut: "EN_ATTENTE",
        tentatives: 0,
        erreur: null,
        prochaineTentativeLe: null,
        reservation: null,
        reserveeLe: null,
      },
    });
    if (count > 0) {
      await tx.campagne.update({
        where: { id: campagneId },
        data: { statut: "EN_COURS", termineeLe: null },
      });
      await journaliser(
        {
          acteur: profil.id,
          action: "CAMPAGNE_ECHECS_REPRIS",
          cible: campagneId,
          details: `${count} message(s)${inclureIssuesInconnues ? ", issues inconnues comprises" : ""}`,
        },
        tx,
      );
    }
    return { repris: count };
  });
}
