import { db } from "@/server/db";
import {
  CODES_FORMULE,
  type CodeFormule,
  STATUTS_DOSSIER,
  type StatutDossier,
} from "@/server/validation/constantes";

export interface Compte {
  /** Hors dossiers annulés. */
  total: number;
  parStatut: Record<StatutDossier, number>;
}

export interface Statistiques {
  participants: Compte & { parFormule: Record<CodeFormule, Compte> };
  dossiers: Compte;
  clubs: Compte;
  /**
   * Somme des paiements au statut CONFIRME : montant annoncé par le prestataire
   * quand il est connu, sinon montant demandé.
   */
  totalEncaisseFcfa: number;
  /** Part de ce total rattachée à un dossier ou un club annulé. */
  dontEncaisseSurAnnulesFcfa: number;
}

function compteVide(): Compte {
  return {
    total: 0,
    parStatut: Object.fromEntries(STATUTS_DOSSIER.map((s) => [s, 0])) as Compte["parStatut"],
  };
}

function compter(compte: Compte, statut: StatutDossier, nombre = 1): void {
  compte.parStatut[statut] += nombre;
  if (statut !== "ANNULE") compte.total += nombre;
}

export async function calculerStatistiques(): Promise<Statistiques> {
  const confirmes = { statut: "CONFIRME" } as const;
  const [lignes, dossiers, clubs, paiements] = await db.$transaction([
    db.participant.findMany({
      select: { formule: true, dossier: { select: { statut: true } } },
    }),
    db.dossierInscription.findMany({ select: { statut: true } }),
    db.inscriptionClub.findMany({ select: { statut: true } }),
    db.paiement.findMany({
      where: confirmes,
      select: {
        montantFcfa: true,
        montantRecuFcfa: true,
        dossier: { select: { statut: true } },
        inscriptionClub: { select: { statut: true } },
      },
    }),
  ]);

  const stats: Statistiques = {
    participants: {
      ...compteVide(),
      parFormule: Object.fromEntries(
        CODES_FORMULE.map((code) => [code, compteVide()]),
      ) as Record<CodeFormule, Compte>,
    },
    dossiers: compteVide(),
    clubs: compteVide(),
    totalEncaisseFcfa: 0,
    dontEncaisseSurAnnulesFcfa: 0,
  };
  for (const p of paiements) {
    const montant = p.montantRecuFcfa ?? p.montantFcfa;
    stats.totalEncaisseFcfa += montant;
    if ((p.dossier ?? p.inscriptionClub)?.statut === "ANNULE") {
      stats.dontEncaisseSurAnnulesFcfa += montant;
    }
  }
  for (const { formule, dossier } of lignes) {
    compter(stats.participants, dossier.statut);
    compter(stats.participants.parFormule[formule], dossier.statut);
  }
  for (const { statut } of dossiers) compter(stats.dossiers, statut);
  for (const { statut } of clubs) compter(stats.clubs, statut);
  return stats;
}
