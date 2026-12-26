// Mention portée par chaque rapport : est-il postérieur au dernier arrêté des comptes ?
import type { Prisma } from "@/generated/prisma/client";
import { aujourdhui } from "@/server/projet/dates";

import type { Donnees } from "../calcul/donnees";
import { jourPaiement } from "../calcul/recettes";

export interface InfoArrete {
  /** Celui dont la date arrêtée est la plus récente. */
  dernierArrete: { id: string; date: string; le: Date } | null;
  /**
   * Vrai si la période du rapport dépasse la date arrêtée, ou si des écritures datées
   * jusqu'à cette date ont été enregistrées ou modifiées après l'arrêté. Une suppression
   * ne laisse pas de trace ici.
   */
  posterieurAuDernierArrete: boolean;
}

function ecrituresApres(donnees: Donnees, date: string, le: Date): boolean {
  const apres = (instant: Date | null | undefined) => !!instant && instant > le;
  return (
    donnees.paiements.some(
      (p) =>
        jourPaiement(p) <= date &&
        (apres(p.updatedAt) || apres(p.dossier?.annuleLe) || apres(p.inscriptionClub?.annuleLe)),
    ) ||
    donnees.versements.some(
      (v) => v.dateReception !== null && v.dateReception <= date && apres(v.updatedAt),
    ) ||
    donnees.apports.some(
      (a) => aujourdhui(a.entreprise.etapeLe) <= date && apres(a.updatedAt),
    ) ||
    donnees.recettes.some((r) => r.date <= date && apres(r.updatedAt)) ||
    donnees.lignes.some((l) =>
      l.depenses.some(
        (d) =>
          (d.date <= date || (d.payeeLe !== null && aujourdhui(d.payeeLe) <= date)) &&
          apres(d.updatedAt),
      ),
    )
  );
}

/** `finPeriode` : dernier jour que couvre le rapport. */
export async function infoArrete(
  tx: Prisma.TransactionClient,
  donnees: Donnees,
  finPeriode: string,
): Promise<InfoArrete> {
  const dernier = await tx.arreteComptes.findFirst({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: { id: true, date: true, createdAt: true },
  });
  if (!dernier) return { dernierArrete: null, posterieurAuDernierArrete: false };
  const { id, date, createdAt } = dernier;
  return {
    dernierArrete: { id, date, le: createdAt },
    posterieurAuDernierArrete: finPeriode > date || ecrituresApres(donnees, date, createdAt),
  };
}
