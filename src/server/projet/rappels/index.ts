// Rappels, déclenchés par un planificateur externe (route `/api/projet/rappels`) : un
// appel par jour ou par heure donne le même résultat.
//
// 1. Notifications dans l'application : échéance proche (7 jours, veille), retard.
// 2. Courriels. Chacun a une clé unique dans `EnvoiRappel`, réservée AVANT l'envoi :
//    deux appels simultanés ne peuvent pas envoyer le même. Seul un ECHEC est retenté,
//    `MAX_TENTATIVES` fois au plus. Une ligne restée RESERVE (arrêt pendant l'envoi)
//    n'est jamais reprise : le message est peut-être parti.
//
// Sans SMTP configuré, AUCUNE ligne n'est écrite : les rappels encore pertinents partent
// au premier appel qui suit la configuration.
import { Prisma } from "@/generated/prisma/client";
import { obtenirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import {
  gabaritActiviteAttribuee,
  gabaritEcheanceDemain,
  gabaritEcheanceSeptJours,
  gabaritRecapitulatifRetards,
  type ActiviteRappelee,
} from "@/server/courriels/gabaritsRappels";
import { db } from "@/server/db";

import { STATUTS_OUVERTS, type TypeRappel } from "../constantes";
import { ajouterJours, aujourdhui, formaterJour, joursEntre } from "../dates";
import { peutVoirActivite, type Profil } from "../droits";
import { notifier } from "../notifier";
import { listerProfils } from "../profil";
import { nomCommission } from "../referentiel";

export const MAX_TENTATIVES = 5;
/** Courriels tentés au plus par appel ; le reste part aux appels suivants. */
export const MAX_ENVOIS_PAR_APPEL = 100;
/** Échecs d'affilée qui arrêtent l'appel : le serveur SMTP est sans doute indisponible. */
export const ECHECS_CONSECUTIFS_MAX = 3;
/** Au-delà, une attribution n'est plus annoncée par courriel. */
export const JOURS_ANNONCE_ATTRIBUTION = 7;

const AVANCE_ECHEANCE = 7;
const RESERVATION_BLOQUEE_MS = 60 * 60 * 1000;

export interface BilanRappels {
  notifications: { echeanceProche: number; enRetard: number };
  courriels: {
    envoyes: number;
    echecs: number;
    /** À envoyer, mais laissés à un appel suivant (pas de SMTP, limite, panne). */
    differes: number;
    /** Abandonnés après `MAX_TENTATIVES` échecs, parmi les rappels encore pertinents. */
    abandonnes: number;
    /** Réservés depuis plus d'une heure sans issue connue : à vérifier à la main. */
    bloques: number;
  };
  /** 1 si un transport réel est configuré, 0 sinon. */
  transportConfigure: 0 | 1;
}

const CHAMPS_ACTIVITE = {
  id: true,
  titre: true,
  commission: true,
  echeance: true,
  responsableId: true,
  participants: { select: { compteId: true } },
} satisfies Prisma.ActiviteSelect;

type ActiviteLue = Prisma.ActiviteGetPayload<{ select: typeof CHAMPS_ACTIVITE }>;

/** Responsable et participants qui sont actifs et voient toujours l'activité. */
function concernes(activite: ActiviteLue, profils: Map<string, Profil>): string[] {
  const ids = [activite.responsableId, ...activite.participants.map((p) => p.compteId)];
  return [...new Set(ids)].filter((id): id is string => {
    const profil = id ? profils.get(id) : undefined;
    return profil !== undefined && peutVoirActivite(profil, activite);
  });
}

const rappelee = ({ titre, commission, echeance }: ActiviteLue): ActiviteRappelee => ({
  titre,
  commission: nomCommission(commission),
  echeance: echeance && formaterJour(echeance),
});

interface Destinataire {
  email: string;
  nom: string;
}

interface Candidat {
  cle: string;
  type: TypeRappel;
  compteId: string;
  activiteId?: string;
  courriel: (destinataire: Destinataire) => Courriel;
}

async function notifierEcheances(
  activites: ActiviteLue[],
  profils: Map<string, Profil>,
  jour: string,
) {
  const bilan = { echeanceProche: 0, enRetard: 0 };
  for (const activite of activites) {
    const { id, titre, echeance } = activite;
    const destinataires = concernes(activite, profils);
    if (!echeance || destinataires.length === 0) continue;
    const jours = joursEntre(jour, echeance);
    const notifiee = { id, titre, echeance };
    if (jours < 0) {
      const prevenus = await notifier(
        { type: "ACTIVITE_EN_RETARD", activite: notifiee },
        { destinataires },
      );
      bilan.enRetard += prevenus.length;
    } else {
      const rappel = jours <= 1 ? "DEMAIN" : "SEPT_JOURS";
      const prevenus = await notifier(
        { type: "ECHEANCE_PROCHE", activite: notifiee, rappel },
        { destinataires },
      );
      bilan.echeanceProche += prevenus.length;
    }
  }
  return bilan;
}

async function attributions(
  profils: Map<string, Profil>,
  maintenant: Date,
): Promise<Candidat[]> {
  const depuis = new Date(maintenant.getTime() - JOURS_ANNONCE_ATTRIBUTION * 86_400_000);
  const lignes = await db.notification.findMany({
    // Déjà lue : le compte est au courant, le courriel n'apporterait rien.
    where: {
      type: "ACTIVITE_ATTRIBUEE",
      lueLe: null,
      createdAt: { gte: depuis },
      activite: { statut: { in: [...STATUTS_OUVERTS] } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, compteId: true, activite: { select: CHAMPS_ACTIVITE } },
  });
  return lignes.flatMap(({ id, compteId, activite }) => {
    // Retiré de l'activité ou de la commission depuis : rien à annoncer.
    if (!activite || !concernes(activite, profils).includes(compteId)) return [];
    return [
      {
        cle: `ACTIVITE_ATTRIBUEE:${id}`,
        type: "ACTIVITE_ATTRIBUEE" as const,
        compteId,
        activiteId: activite.id,
        courriel: (d: Destinataire) => gabaritActiviteAttribuee(d, rappelee(activite)),
      },
    ];
  });
}

function echeances(
  activites: ActiviteLue[],
  profils: Map<string, Profil>,
  jour: string,
): Candidat[] {
  return activites.flatMap((activite) => {
    const { id, echeance } = activite;
    if (!echeance || echeance < jour) return [];
    const jours = joursEntre(jour, echeance);
    const type = jours <= 1 ? "ECHEANCE_DEMAIN" : "ECHEANCE_SEPT_JOURS";
    const gabarit = jours <= 1 ? gabaritEcheanceDemain : gabaritEcheanceSeptJours;
    return concernes(activite, profils).map((compteId) => ({
      cle: `${type}:${id}:${echeance}:${compteId}`,
      type,
      compteId,
      activiteId: id,
      courriel: (d: Destinataire) => gabarit(d, rappelee(activite), jours),
    }));
  });
}

/** Un récapitulatif par compte et par semaine (du lundi au dimanche). */
function recapitulatifs(
  activites: ActiviteLue[],
  profils: Map<string, Profil>,
  jour: string,
): Candidat[] {
  // 1970-01-05 était un lundi.
  const lundi = ajouterJours(jour, -(joursEntre("1970-01-05", jour) % 7));
  const parCompte = new Map<string, ActiviteRappelee[]>();
  for (const activite of activites) {
    if (!activite.echeance || activite.echeance >= jour) continue;
    for (const compteId of concernes(activite, profils)) {
      parCompte.set(compteId, [...(parCompte.get(compteId) ?? []), rappelee(activite)]);
    }
  }
  return [...parCompte].map(([compteId, retards]) => ({
    cle: `RECAPITULATIF_RETARDS:${lundi}:${compteId}`,
    type: "RECAPITULATIF_RETARDS" as const,
    compteId,
    courriel: (d: Destinataire) => gabaritRecapitulatifRetards(d, retards),
  }));
}

/** Vrai si cet appel a obtenu le droit d'envoyer. */
async function reserver({ cle, type, compteId, activiteId }: Candidat): Promise<boolean> {
  try {
    await db.envoiRappel.create({ data: { cle, type, compteId, activiteId } });
    return true;
  } catch (erreur) {
    const dejaPrise =
      erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002";
    if (!dejaPrise) throw erreur;
    // Reprise d'un échec : la mise à jour conditionnelle n'aboutit que pour un appel.
    const { count } = await db.envoiRappel.updateMany({
      where: { cle, statut: "ECHEC", tentatives: { lt: MAX_TENTATIVES } },
      data: { statut: "RESERVE", tentatives: { increment: 1 }, erreur: null },
    });
    return count === 1;
  }
}

/** Classe de l'erreur et code du transport, jamais son message. */
function decrireErreur(erreur: unknown): string {
  if (!(erreur instanceof Error)) return typeof erreur;
  const { code } = erreur as { code?: unknown };
  return typeof code === "string" && /^[A-Z_]{1,32}$/.test(code)
    ? `${erreur.constructor.name} ${code}`
    : erreur.constructor.name;
}

async function envoyer(candidats: Candidat[], bilan: BilanRappels["courriels"]) {
  const comptes = await db.compteComite.findMany({
    where: { actif: true, rappelsCourriel: true },
    select: { id: true, email: true, nom: true },
  });
  const destinataires = new Map(comptes.map((c) => [c.id, c]));
  const journal = await db.envoiRappel.findMany({
    where: { cle: { in: candidats.map((c) => c.cle) } },
    select: { cle: true, statut: true, tentatives: true },
  });
  const parCle = new Map(journal.map((e) => [e.cle, e]));

  const nouveaux: Candidat[] = [];
  const reprises: Candidat[] = [];
  for (const candidat of candidats) {
    if (!destinataires.has(candidat.compteId)) continue;
    const envoi = parCle.get(candidat.cle);
    if (!envoi) nouveaux.push(candidat);
    else if (envoi.statut !== "ECHEC") continue;
    else if (envoi.tentatives >= MAX_TENTATIVES) bilan.abandonnes += 1;
    else reprises.push(candidat);
  }
  // Les reprises en dernier : une adresse refusée ne retarde pas les autres.
  const aEnvoyer = [...nouveaux, ...reprises];

  const mailer = obtenirMailer();
  if (mailer === mailerConsole) {
    bilan.differes = aEnvoyer.length;
    return;
  }

  let tentes = 0;
  let echecsDAffilee = 0;
  for (const candidat of aEnvoyer) {
    if (tentes >= MAX_ENVOIS_PAR_APPEL || echecsDAffilee >= ECHECS_CONSECUTIFS_MAX) {
      bilan.differes += 1;
      continue;
    }
    if (!(await reserver(candidat))) continue;
    tentes += 1;
    const { cle } = candidat;
    try {
      await mailer.envoyer(candidat.courriel(destinataires.get(candidat.compteId)!));
    } catch (erreur) {
      const description = decrireErreur(erreur);
      console.error(`[rappels] Échec d'envoi (${candidat.type}) : ${description}.`);
      await db.envoiRappel.update({
        where: { cle },
        data: { statut: "ECHEC", erreur: description },
      });
      bilan.echecs += 1;
      echecsDAffilee += 1;
      continue;
    }
    // Hors du `try` : un message parti ne doit jamais être marqué en échec.
    await db.envoiRappel.update({
      where: { cle },
      data: { statut: "ENVOYE", envoyeLe: new Date() },
    });
    bilan.envoyes += 1;
    echecsDAffilee = 0;
  }
}

/** Sans session ni droit propre : réservé à la route protégée par `CRON_SECRET`. */
export async function executerRappels(maintenant: Date = new Date()): Promise<BilanRappels> {
  const jour = aujourdhui(maintenant);
  const profils = new Map((await listerProfils()).map((p) => [p.id, p]));
  const activites = await db.activite.findMany({
    where: {
      statut: { in: [...STATUTS_OUVERTS] },
      echeance: { not: null, lte: ajouterJours(jour, AVANCE_ECHEANCE) },
    },
    orderBy: [{ echeance: "asc" }, { id: "asc" }],
    select: CHAMPS_ACTIVITE,
  });

  const notifications = await notifierEcheances(activites, profils, jour);

  const courriels = { envoyes: 0, echecs: 0, differes: 0, abandonnes: 0, bloques: 0 };
  await envoyer(
    [
      ...(await attributions(profils, maintenant)),
      ...echeances(activites, profils, jour),
      ...recapitulatifs(activites, profils, jour),
    ],
    courriels,
  );
  courriels.bloques = await db.envoiRappel.count({
    where: {
      statut: "RESERVE",
      updatedAt: { lt: new Date(Date.now() - RESERVATION_BLOQUEE_MS) },
    },
  });

  return {
    notifications,
    courriels,
    transportConfigure: obtenirMailer() === mailerConsole ? 0 : 1,
  };
}
