// Tableau de bord du sponsoring (comptes habilités), objectif global, et indicateur agrégé
// ouvert à tout le comité.
//
// Le promis et le reste ne portent que sur les entreprises CONFIRME : une proposition en
// cours ou refusée n'est pas un engagement. L'encaissé total et l'attente comptent tout
// l'argent effectivement reçu, quelle que soit l'étape. Chaque champ de `TotauxTableau` dit
// son périmètre dans son nom.
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import { aujourdhui } from "@/server/projet/dates";
import { exiger } from "@/server/projet/droits";

import { contrepartieEnRetard } from "../contreparties";
import {
  ETAPES_SPONSOR,
  ID_REGLAGE_SPONSORING,
  LIBELLES_ETAPE_SPONSOR,
  type EtapeSponsor,
} from "../constantes";
import {
  peutReglerObjectif,
  peutVoirIndicateurSponsoring,
  peutVoirSponsors,
  type ProfilSponsoring,
} from "../droits";
import { totaliser } from "../engagements/totaux";

export const NOMBRE_ACTIVITES_RECENTES = 15;

export type GenreActivite = "ECHANGE" | "ETAPE" | "VERSEMENT_VALIDE";

export interface ActiviteRecente {
  genre: GenreActivite;
  le: string;
  entreprise: { id: string; raisonSociale: string };
  auteur: string;
}

export interface TotauxTableau {
  /** Promis en numéraire par les entreprises CONFIRME. */
  promisConfirmesFcfa: number;
  /** Versements validés non annulés, quelle que soit l'étape. */
  encaisseTotalFcfa: number;
  /** La part reçue des entreprises CONFIRME. */
  encaisseConfirmesFcfa: number;
  /**
   * Somme des `promis − encaissé` positifs, entreprise CONFIRME par entreprise : le
   * trop-perçu de l'une ne compense pas le reste d'une autre.
   */
  resteAEncaisserConfirmesFcfa: number;
  /** Somme des `encaissé − promis` positifs des entreprises CONFIRME. */
  tropPercuConfirmesFcfa: number;
  /** Réceptions saisies, pas encore validées, quelle que soit l'étape. */
  enAttenteValidationTotalFcfa: number;
}

export interface TableauSponsoring {
  parEtape: { etape: EtapeSponsor; libelle: string; nombre: number }[];
  totaux: TotauxTableau;
  /** Apports en nature des entreprises confirmées, hors trésorerie. */
  enNature: { nombre: number; valeurEstimeeFcfa: number };
  objectifFcfa: number | null;
  /** Encaissé rapporté à l'objectif, arrondi à l'entier inférieur ; `null` sans objectif. */
  pourcentageObjectif: number | null;
  relancesDues: {
    echangeId: string;
    entreprise: { id: string; raisonSociale: string };
    porteur: { id: string; nom: string } | null;
    relanceLe: string;
    prochaineAction: string | null;
  }[];
  contrepartiesEnRetard: {
    id: string;
    entreprise: { id: string; raisonSociale: string };
    libelle: string;
    echeance: string;
    responsable: { id: string; nom: string } | null;
  }[];
  activiteRecente: ActiviteRecente[];
}

export interface IndicateurSponsoring {
  nombreConfirmes: number;
  pourcentageObjectif: number | null;
}

const pourcentage = (encaisse: number, objectif: number | null) =>
  objectif ? Math.floor((encaisse * 100) / objectif) : null;

async function lireObjectif(): Promise<number | null> {
  const reglage = await db.reglageSponsoring.findUnique({
    where: { id: ID_REGLAGE_SPONSORING },
    select: { objectifFcfa: true },
  });
  return reglage?.objectifFcfa ?? null;
}

/** Versements qui comptent : les annulés sont exclus de tous les totaux. */
const lireVersements = () =>
  db.versementSponsor.findMany({
    where: { annuleLe: null },
    select: {
      entrepriseId: true,
      montantRecuFcfa: true,
      valideParId: true,
      annuleLe: true,
    },
  });

const ENTREPRISE = { select: { id: true, raisonSociale: true } } as const;
const COMPTE = { select: { id: true, nom: true } } as const;

async function activiteRecente(): Promise<ActiviteRecente[]> {
  const take = NOMBRE_ACTIVITES_RECENTES;
  const echanges = await db.echangeSponsor.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { createdAt: true, entreprise: ENTREPRISE, auteur: COMPTE },
  });
  const etapes = await db.changementEtape.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { createdAt: true, entreprise: ENTREPRISE, auteur: COMPTE },
  });
  const versements = await db.versementSponsor.findMany({
    where: { valideLe: { not: null }, annuleLe: null },
    orderBy: [{ valideLe: "desc" }, { id: "desc" }],
    take,
    select: { valideLe: true, entreprise: ENTREPRISE, validePar: COMPTE },
  });
  const ligne = (
    genre: GenreActivite,
    le: Date,
    entreprise: ActiviteRecente["entreprise"],
    auteur: string,
  ): ActiviteRecente => ({ genre, le: le.toISOString(), entreprise, auteur });
  return [
    ...echanges.map((e) => ligne("ECHANGE", e.createdAt, e.entreprise, e.auteur.nom)),
    ...etapes.map((e) => ligne("ETAPE", e.createdAt, e.entreprise, e.auteur.nom)),
    ...versements.flatMap((v) =>
      v.valideLe && v.validePar
        ? [ligne("VERSEMENT_VALIDE", v.valideLe, v.entreprise, v.validePar.nom)]
        : [],
    ),
  ]
    .sort((a, b) => b.le.localeCompare(a.le))
    .slice(0, take);
}

export async function lireTableau(profil: ProfilSponsoring): Promise<TableauSponsoring> {
  exiger(peutVoirSponsors(profil));
  const jour = aujourdhui();
  const entreprises = await db.entreprise.findMany({
    select: {
      id: true,
      etape: true,
      engagement: {
        select: { nature: true, montantPromisFcfa: true, valeurEstimeeFcfa: true },
      },
    },
  });
  const confirmees = entreprises.filter(({ etape }) => etape === "CONFIRME");
  const idsConfirmes = new Set(confirmees.map(({ id }) => id));
  const versements = await lireVersements();
  const promis = confirmees.reduce(
    (total, { engagement }) => total + (engagement?.montantPromisFcfa ?? 0),
    0,
  );
  const tous = totaliser(promis, versements);
  const desConfirmes = totaliser(
    promis,
    versements.filter(({ entrepriseId }) => idsConfirmes.has(entrepriseId)),
  );
  const restes = confirmees.map(
    ({ id, engagement }) =>
      totaliser(
        engagement?.montantPromisFcfa ?? 0,
        versements.filter(({ entrepriseId }) => entrepriseId === id),
      ).resteFcfa,
  );
  const enNature = confirmees.filter(({ engagement }) => engagement?.nature === "EN_NATURE");

  const relances = await db.echangeSponsor.findMany({
    where: { relanceLe: { lte: jour }, relanceFaiteLe: null },
    orderBy: [{ relanceLe: "asc" }, { id: "asc" }],
    select: {
      id: true,
      relanceLe: true,
      prochaineAction: true,
      entreprise: { select: { id: true, raisonSociale: true, porteur: COMPTE } },
    },
  });
  const contreparties = await db.contrepartieSponsor.findMany({
    where: { echeance: { lt: jour }, statut: { not: "FAITE" } },
    orderBy: [{ echeance: "asc" }, { id: "asc" }],
    select: {
      id: true,
      libelle: true,
      echeance: true,
      statut: true,
      entreprise: ENTREPRISE,
      responsable: COMPTE,
    },
  });
  const objectifFcfa = await lireObjectif();

  return {
    parEtape: ETAPES_SPONSOR.map((etape) => ({
      etape,
      libelle: LIBELLES_ETAPE_SPONSOR[etape],
      nombre: entreprises.filter((e) => e.etape === etape).length,
    })),
    totaux: {
      promisConfirmesFcfa: promis,
      encaisseTotalFcfa: tous.encaisseFcfa,
      encaisseConfirmesFcfa: desConfirmes.encaisseFcfa,
      resteAEncaisserConfirmesFcfa: restes.reduce((total, r) => total + Math.max(0, r), 0),
      tropPercuConfirmesFcfa: restes.reduce((total, r) => total + Math.max(0, -r), 0),
      enAttenteValidationTotalFcfa: tous.enAttenteFcfa,
    },
    enNature: {
      nombre: enNature.length,
      valeurEstimeeFcfa: enNature.reduce(
        (total, { engagement }) => total + (engagement?.valeurEstimeeFcfa ?? 0),
        0,
      ),
    },
    objectifFcfa,
    pourcentageObjectif: pourcentage(tous.encaisseFcfa, objectifFcfa),
    relancesDues: relances.map(({ id, relanceLe, prochaineAction, entreprise }) => ({
      echangeId: id,
      entreprise: { id: entreprise.id, raisonSociale: entreprise.raisonSociale },
      porteur: entreprise.porteur,
      relanceLe: relanceLe!,
      prochaineAction,
    })),
    contrepartiesEnRetard: contreparties
      .filter((c) => contrepartieEnRetard(c, jour))
      .map(({ id, entreprise, libelle, echeance, responsable }) => ({
        id,
        entreprise,
        libelle,
        echeance: echeance!,
        responsable,
      })),
    activiteRecente: await activiteRecente(),
  };
}

/**
 * Tout compte actif. Le type de retour ne porte QUE ces deux nombres : ni nom, ni montant,
 * ni objectif.
 */
export async function lireIndicateur(profil: ProfilSponsoring): Promise<IndicateurSponsoring> {
  exiger(peutVoirIndicateurSponsoring(profil));
  const nombreConfirmes = await db.entreprise.count({ where: { etape: "CONFIRME" } });
  const { encaisseFcfa } = totaliser(0, await lireVersements());
  return {
    nombreConfirmes,
    pourcentageObjectif: pourcentage(encaisseFcfa, await lireObjectif()),
  };
}

export async function reglerObjectif(
  { objectifFcfa }: { objectifFcfa: number | null },
  profil: ProfilSponsoring,
): Promise<{ objectifFcfa: number | null }> {
  exiger(peutReglerObjectif(profil));
  return db.$transaction(async (tx) => {
    await tx.reglageSponsoring.upsert({
      where: { id: ID_REGLAGE_SPONSORING },
      create: { id: ID_REGLAGE_SPONSORING, objectifFcfa, modifieParId: profil.id },
      update: { objectifFcfa, modifieParId: profil.id },
    });
    await journaliser(
      { acteur: profil.id, action: "SPONSORING_OBJECTIF_REGLE", cible: ID_REGLAGE_SPONSORING },
      tx,
    );
    return { objectifFcfa };
  });
}
