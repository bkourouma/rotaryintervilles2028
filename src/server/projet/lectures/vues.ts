// Formes renvoyées par les lectures, `select` qui les alimentent et ordre d'urgence.
// Uniquement des `select` explicites : d'un compte, seuls l'identifiant et le nom sortent.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

import {
  estClos,
  RANG_PRIORITE,
  type PrecisionEcheance,
  type PrioriteActivite,
  type StatutActivite,
  type StatutJalon,
} from "../constantes";
import { echeancePassee, libelleEcheance } from "../dates";
import { LIBELLE_TRANSVERSAL, nomCommission } from "../referentiel";

export const CHAMPS_PERSONNE = { id: true, nom: true } as const;

export interface Personne {
  id: string;
  nom: string;
}

export const CHAMPS_ACTIVITE = {
  id: true,
  titre: true,
  description: true,
  commission: true,
  statut: true,
  motifBlocage: true,
  priorite: true,
  avancement: true,
  dateDebut: true,
  echeance: true,
  responsable: { select: CHAMPS_PERSONNE },
  participants: {
    select: { compte: { select: CHAMPS_PERSONNE } },
    orderBy: [{ compte: { nom: "asc" } }, { compteId: "asc" }],
  },
  etiquettes: { select: { cle: true, libelle: true }, orderBy: { cle: "asc" } },
  sousTaches: { select: { faite: true } },
  jalon: { select: { id: true, titre: true } },
} satisfies Prisma.ActiviteSelect;

export type LigneActivite = Prisma.ActiviteGetPayload<{ select: typeof CHAMPS_ACTIVITE }>;

export interface ResumeActivite {
  id: string;
  titre: string;
  commission: string;
  nomCommission: string;
  statut: StatutActivite;
  motifBlocage: string | null;
  priorite: PrioriteActivite;
  avancement: number;
  dateDebut: string | null;
  echeance: string | null;
  enRetard: boolean;
  responsable: Personne | null;
  participants: Personne[];
  etiquettes: { cle: string; libelle: string }[];
  sousTaches: { faites: number; total: number };
}

/** En retard : ouverte et échéance strictement passée. */
export function estEnRetard(
  { statut, echeance }: { statut: StatutActivite; echeance: string | null },
  jour: string,
): boolean {
  return !estClos(statut) && echeance !== null && echeance < jour;
}

export function resumer(ligne: LigneActivite, jour: string): ResumeActivite {
  return {
    id: ligne.id,
    titre: ligne.titre,
    commission: ligne.commission,
    nomCommission: nomCommission(ligne.commission),
    statut: ligne.statut,
    motifBlocage: ligne.motifBlocage,
    priorite: ligne.priorite,
    avancement: ligne.avancement,
    dateDebut: ligne.dateDebut,
    echeance: ligne.echeance,
    enRetard: estEnRetard(ligne, jour),
    responsable: ligne.responsable,
    participants: ligne.participants.map(({ compte }) => compte),
    etiquettes: ligne.etiquettes,
    sousTaches: {
      faites: ligne.sousTaches.filter(({ faite }) => faite).length,
      total: ligne.sousTaches.length,
    },
  };
}

/**
 * Ordre d'urgence : ouvertes avant closes, en retard d'abord, puis échéance la plus
 * proche (sans échéance en dernier), puis priorité, puis titre.
 */
export function comparerUrgence(a: ResumeActivite, b: ResumeActivite): number {
  return (
    Number(estClos(a.statut)) - Number(estClos(b.statut)) ||
    Number(b.enRetard) - Number(a.enRetard) ||
    Number(a.echeance === null) - Number(b.echeance === null) ||
    (a.echeance ?? "").localeCompare(b.echeance ?? "") ||
    RANG_PRIORITE[b.priorite] - RANG_PRIORITE[a.priorite] ||
    a.titre.localeCompare(b.titre, "fr") ||
    a.id.localeCompare(b.id)
  );
}

/** L'appelant restreint TOUJOURS `where` aux commissions visibles. */
export async function lireActivites(
  where: Prisma.ActiviteWhereInput,
  jour: string,
): Promise<ResumeActivite[]> {
  const lignes = await db.activite.findMany({ where, select: CHAMPS_ACTIVITE });
  return lignes.map((ligne) => resumer(ligne, jour)).sort(comparerUrgence);
}

export const CHAMPS_JALON = {
  id: true,
  titre: true,
  description: true,
  commission: true,
  statut: true,
  precision: true,
  echeance: true,
  periode: true,
} satisfies Prisma.JalonSelect;

export interface VueJalon {
  id: string;
  titre: string;
  description: string | null;
  commission: string | null;
  nomCommission: string;
  statut: StatutJalon;
  precision: PrecisionEcheance;
  echeance: string | null;
  periode: string | null;
  /** « 28 janvier 2027 », « février 2028 » ou « J+15 ». */
  libelleEcheance: string;
  /** Encore « à venir » alors que son échéance est entièrement passée. */
  depasse: boolean;
}

export function vueJalon(
  jalon: Prisma.JalonGetPayload<{ select: typeof CHAMPS_JALON }>,
  jour: string,
): VueJalon {
  const { id, titre, description, commission, statut, precision, echeance, periode } = jalon;
  return {
    id,
    titre,
    description,
    commission,
    nomCommission: commission ? nomCommission(commission) : LIBELLE_TRANSVERSAL,
    statut,
    precision,
    echeance,
    periode,
    libelleEcheance: libelleEcheance(jalon),
    depasse: statut === "A_VENIR" && echeancePassee(jalon, jour),
  };
}
