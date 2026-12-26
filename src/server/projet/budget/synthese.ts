// Calcul des synthèses, en entiers FCFA. Une dépense annulée ne compte dans aucun total :
// son montant n'apparaît que dans `annuleFcfa`.
//
// - engagé : toutes les dépenses, payées et non validées comprises ;
// - payé : la part de l'engagé au statut PAYEE ;
// - reste : prévu moins engagé, négatif en cas de dépassement ;
// - en attente : la part de l'engagé qui n'est pas encore validée, dépenses en attente de
//   seconde approbation comprises ;
// - annulé : les dépenses annulées, à part.
import type { StatutDepense } from "../constantes";

export interface Synthese {
  prevuFcfa: number;
  engageFcfa: number;
  payeFcfa: number;
  resteFcfa: number;
  enAttenteValidationFcfa: number;
  annuleFcfa: number;
}

interface DepenseComptee {
  montantFcfa: number;
  statut: StatutDepense;
  valideeParId: string | null;
  annuleeLe: Date | null;
}

export function synthetiserLigne(prevuFcfa: number, depenses: DepenseComptee[]): Synthese {
  const somme = (retenue: (depense: DepenseComptee) => boolean, annulees = false) =>
    depenses.reduce(
      (total, d) =>
        (d.annuleeLe !== null) === annulees && retenue(d) ? total + d.montantFcfa : total,
      0,
    );
  const engageFcfa = somme(() => true);
  return {
    prevuFcfa,
    engageFcfa,
    payeFcfa: somme((d) => d.statut === "PAYEE"),
    resteFcfa: prevuFcfa - engageFcfa,
    enAttenteValidationFcfa: somme((d) => d.valideeParId === null),
    annuleFcfa: somme(() => true, true),
  };
}

export function additionner(syntheses: Synthese[]): Synthese {
  const total: Synthese = {
    prevuFcfa: 0,
    engageFcfa: 0,
    payeFcfa: 0,
    resteFcfa: 0,
    enAttenteValidationFcfa: 0,
    annuleFcfa: 0,
  };
  for (const synthese of syntheses) {
    for (const cle of Object.keys(total) as (keyof Synthese)[]) total[cle] += synthese[cle];
  }
  return total;
}
