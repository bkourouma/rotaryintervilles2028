// Logique d’affichage de la situation par commission. Aucun montant n’est recalculé. Module pur.
import type { Situation } from "@/server/budget/rapports/lectures";

import type { EtatDepense } from "../etat";

type Commission = Situation["commissions"][number];
type Depense = Commission["lignes"][number]["depenses"][number];

/** Les commissions qui ont des lignes d’abord ; les autres sont citées à part. */
export function repartir(commissions: readonly Commission[]) {
  return {
    avecBudget: commissions.filter((c) => c.lignes.length > 0),
    sansBudget: commissions.filter((c) => c.lignes.length === 0),
  };
}

/** L’annulation se teste avant le statut. La seconde approbation n’est pas distinguée ici. */
export function etatDepenseSituation({
  annulee,
  statut,
  validee,
  administrateurRequis,
}: Pick<Depense, "annulee" | "statut" | "validee" | "administrateurRequis">): EtatDepense {
  if (annulee) return "annulee";
  if (statut === "PAYEE") return "payee";
  if (validee) return "approuvee";
  return administrateurRequis ? "seconde" : "attente";
}

export function quatreChiffres(s: {
  prevuFcfa: number;
  engageFcfa: number;
  payeFcfa: number;
  resteFcfa: number;
}) {
  return [
    { terme: "Prévu", valeur: s.prevuFcfa },
    { terme: "Engagé", valeur: s.engageFcfa },
    { terme: "Payé", valeur: s.payeFcfa },
    { terme: "Reste", valeur: s.resteFcfa },
  ];
}
