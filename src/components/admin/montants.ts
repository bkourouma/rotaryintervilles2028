// Lecture des montants d’un paiement à vérifier. Suit les règles de `validerPaiement`
// (src/server/paiement/transitions.ts), qui reste seul juge : ici, on explique.
import type { StatutDossier } from "@/server/validation/constantes";

export interface MontantsPaiement {
  /** Total dû par l’inscription. */
  attendu: number;
  /** Montant demandé au payeur pour ce paiement. */
  demande: number;
  /** Montant annoncé par le prestataire ; `null` s’il n’est pas communiqué. */
  recu: number | null;
}

/**
 * - `conforme` : reçu et demandé couvrent exactement le total ;
 * - `a-rapprocher` : rien d’anormal, mais le montant reçu n’est pas communiqué ;
 * - `trop-percu` : la somme dépasse le total ;
 * - `insuffisant` : le total n’est pas couvert, le moteur refuse la validation ;
 * - `deja-payee`, `annulee` : l’inscription n’attend plus d’argent, remboursement à étudier.
 */
export type Verdict =
  | "conforme"
  | "a-rapprocher"
  | "trop-percu"
  | "insuffisant"
  | "deja-payee"
  | "annulee";

export interface AnalyseMontants {
  verdict: Verdict;
  /** Somme que la validation comptera comme encaissée. */
  retenu: number;
  /** Différence avec le total dû, toujours positive. */
  ecart: number;
  validable: boolean;
}

/** Rien à comparer : les montants connus sont tous égaux au total dû. */
export function montantsConcordants({ attendu, demande, recu }: MontantsPaiement): boolean {
  return demande === attendu && (recu === null || recu === attendu);
}

export function analyserMontants(
  { attendu, demande, recu }: MontantsPaiement,
  statut: StatutDossier,
): AnalyseMontants {
  const retenu = recu ?? demande;
  const ecart = Math.abs(retenu - attendu);
  if (statut === "PAYE") return { verdict: "deja-payee", retenu, ecart, validable: true };
  if (statut === "ANNULE") return { verdict: "annulee", retenu, ecart, validable: true };

  const manque = attendu - Math.min(demande, retenu);
  if (manque > 0) return { verdict: "insuffisant", retenu, ecart: manque, validable: false };
  if (retenu > attendu) return { verdict: "trop-percu", retenu, ecart, validable: true };
  return { verdict: recu === null ? "a-rapprocher" : "conforme", retenu, ecart, validable: true };
}
