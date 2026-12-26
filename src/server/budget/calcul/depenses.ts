// LE calcul des dépenses : tableau de bord, trésorerie, situations, compte rendu et arrêté
// passent tous par `etatDepenses`. Module pur, sur les synthèses de la gestion de projet.
//
// Une dépense PAYÉE puis ANNULÉE n'est ni dans le payé ni dans la trésorerie tant qu'aucune
// recette de remboursement VALIDÉE ne lui est liée. Dès qu'il y en a une, la sortie compte de
// nouveau (montant entier, à la date du paiement), la recette comptant en entrée. Elle reste
// « à suivre », pour le reste, tant que les remboursements validés n'atteignent pas son montant.
import { synthetiserLigne, additionner, type Synthese } from "@/server/projet/budget/synthese";
import { aujourdhui } from "@/server/projet/dates";
import { COMMISSIONS, type CommissionId } from "@/server/projet/referentiel";

import type { Donnees } from "./donnees";

export interface SyntheseDepenses extends Synthese {
  /** Engagé, non annulé, pas encore payé. */
  resteAPayerFcfa: number;
}

export interface DepenseDetaillee {
  id: string;
  libelle: string;
  montantFcfa: number;
  date: string;
  statut: "ENGAGEE" | "PAYEE";
  validee: boolean;
  payeeLe: string | null;
  annulee: boolean;
  /** Somme des remboursements validés d'une dépense payée puis annulée ; 0 sinon. */
  rembourseFcfa: number;
  /** Payée puis annulée, et entièrement remboursée. */
  remboursee: boolean;
  /**
   * Situation par commission seulement, pour une dépense en attente : la prochaine
   * approbation est la seconde, réservée à un administrateur.
   */
  administrateurRequis?: boolean;
}

export interface LigneDepenses extends SyntheseDepenses {
  id: string;
  libelle: string;
  depenses: DepenseDetaillee[];
}

export interface CommissionDepenses extends SyntheseDepenses {
  commission: CommissionId;
  nom: string;
  lignes: LigneDepenses[];
}

export interface DepenseASuivre {
  depenseId: string;
  libelle: string;
  commission: string;
  commissionNom: string;
  montantFcfa: number;
  /** Remboursements validés. */
  rembourseFcfa: number;
  /** Ce qui reste à rembourser, toujours positif. */
  resteARembourserFcfa: number;
  payeeLe: string;
  annuleeLe: string;
}

export interface EtatDepenses {
  total: SyntheseDepenses;
  /** Toutes les commissions, dans l'ordre du référentiel. */
  commissions: CommissionDepenses[];
  aSuivre: DepenseASuivre[];
  decaissements: { date: string; montantFcfa: number }[];
}

function cumuler(elements: SyntheseDepenses[]): SyntheseDepenses {
  return {
    ...additionner(elements),
    resteAPayerFcfa: elements.reduce((s, e) => s + e.resteAPayerFcfa, 0),
  };
}

export function etatDepenses(donnees: Donnees, jusquAu?: string): EtatDepenses {
  const retenu = (jour: string) => jusquAu === undefined || jour <= jusquAu;
  const remboursements = new Map<string, number>();
  for (const r of donnees.recettes) {
    if (!r.depenseRembourseeId || r.valideeParId === null || r.annuleeLe !== null) continue;
    if (!retenu(r.date)) continue;
    const cumul = remboursements.get(r.depenseRembourseeId) ?? 0;
    remboursements.set(r.depenseRembourseeId, cumul + r.montantFcfa);
  }
  const aSuivre: DepenseASuivre[] = [];
  const decaissements: EtatDepenses["decaissements"] = [];
  const lignes = [...donnees.lignes].sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));

  const commissions = COMMISSIONS.map(({ id: commission, nom }): CommissionDepenses => {
    const siennes = lignes
      .filter((l) => l.commission === commission)
      .map((ligne): LigneDepenses => {
        const depenses: DepenseDetaillee[] = [];
        for (const d of ligne.depenses) {
          let jourPaye: string | null = null;
          if (d.statut === "PAYEE") jourPaye = d.payeeLe ? aujourdhui(d.payeeLe) : d.date;
          const payee = jourPaye !== null && retenu(jourPaye);
          if (!retenu(d.date) && !payee) continue;
          const annulee = d.annuleeLe !== null;
          const rembourseFcfa = annulee && payee ? (remboursements.get(d.id) ?? 0) : 0;
          const resteARembourserFcfa = Math.max(0, d.montantFcfa - rembourseFcfa);
          const remboursee = annulee && payee && resteARembourserFcfa === 0;
          depenses.push({
            id: d.id,
            libelle: d.libelle,
            montantFcfa: d.montantFcfa,
            date: d.date,
            statut: payee ? "PAYEE" : "ENGAGEE",
            validee: d.valideeParId !== null,
            payeeLe: payee ? jourPaye : null,
            annulee,
            rembourseFcfa,
            remboursee,
          });
          if (payee && (!annulee || rembourseFcfa > 0)) {
            decaissements.push({ date: jourPaye!, montantFcfa: d.montantFcfa });
          }
          if (payee && annulee && !remboursee) {
            aSuivre.push({
              depenseId: d.id,
              libelle: d.libelle,
              commission,
              commissionNom: nom,
              montantFcfa: d.montantFcfa,
              rembourseFcfa,
              resteARembourserFcfa,
              payeeLe: jourPaye!,
              annuleeLe: aujourdhui(d.annuleeLe!),
            });
          }
        }
        const synthese = synthetiserLigne(
          ligne.montantPrevuFcfa,
          depenses.map((d) => ({
            montantFcfa: d.montantFcfa,
            statut: d.statut,
            valideeParId: d.validee ? "validee" : null,
            annuleeLe: d.annulee ? new Date(0) : null,
          })),
        );
        const somme = (garde: (d: DepenseDetaillee) => boolean) =>
          depenses.reduce((s, d) => (garde(d) ? s + d.montantFcfa : s), 0);
        return {
          id: ligne.id,
          libelle: ligne.libelle,
          ...synthese,
          payeFcfa: synthese.payeFcfa + somme((d) => d.rembourseFcfa > 0),
          resteAPayerFcfa: somme((d) => !d.annulee && d.statut === "ENGAGEE"),
          depenses,
        };
      });
    return { commission, nom, ...cumuler(siennes), lignes: siennes };
  });

  return { total: cumuler(commissions), commissions, aSuivre, decaissements };
}
