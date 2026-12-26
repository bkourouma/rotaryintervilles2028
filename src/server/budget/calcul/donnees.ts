// Lecture en base de tout ce que les rapports utilisent. Elle ne calcule rien : les
// recettes se calculent dans `recettes.ts`, les dépenses dans `depenses.ts`.
import type { Prisma } from "@/generated/prisma/client";

/** Toujours dans une transaction : les lectures d'un rapport sont cohérentes entre elles. */
export async function chargerDonnees(tx: Prisma.TransactionClient) {
  return {
    paiements: await tx.paiement.findMany({
      where: { statut: "CONFIRME" },
      select: {
        id: true,
        montantFcfa: true,
        montantRecuFcfa: true,
        confirmeLe: true,
        valideLe: true,
        createdAt: true,
        updatedAt: true,
        dossier: {
          select: {
            id: true,
            statut: true,
            montantTotalFcfa: true,
            annuleLe: true,
            participants: { select: { formule: true, tarifFcfa: true } },
          },
        },
        inscriptionClub: { select: { statut: true, annuleLe: true } },
      },
    }),
    versements: await tx.versementSponsor.findMany({
      where: { montantRecuFcfa: { not: null } },
      select: {
        montantRecuFcfa: true,
        dateReception: true,
        valideParId: true,
        annuleLe: true,
        updatedAt: true,
        entreprise: { select: { id: true, raisonSociale: true } },
      },
    }),
    apports: await tx.engagementSponsor.findMany({
      where: { nature: "EN_NATURE", entreprise: { etape: "CONFIRME" } },
      select: {
        valeurEstimeeFcfa: true,
        updatedAt: true,
        entreprise: { select: { id: true, raisonSociale: true, etapeLe: true } },
      },
    }),
    recettes: await tx.recetteManuelle.findMany({
      select: {
        categorieId: true,
        montantFcfa: true,
        date: true,
        depenseRembourseeId: true,
        valideeParId: true,
        annuleeLe: true,
        updatedAt: true,
      },
    }),
    categories: await tx.categorieRecette.findMany({ select: { id: true, libelle: true } }),
    previsions: await tx.previsionRecette.findMany({
      select: { type: true, formule: true, categorieId: true, montantPrevuFcfa: true },
    }),
    lignes: await tx.ligneBudget.findMany({
      select: {
        id: true,
        commission: true,
        libelle: true,
        montantPrevuFcfa: true,
        depenses: {
          select: {
            id: true,
            libelle: true,
            montantFcfa: true,
            date: true,
            statut: true,
            valideeParId: true,
            payeeLe: true,
            annuleeLe: true,
            updatedAt: true,
          },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
    }),
  };
}

export type Donnees = Awaited<ReturnType<typeof chargerDonnees>>;
