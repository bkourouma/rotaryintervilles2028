// État affiché d’une dépense. L’annulation se teste avant le statut (contrat du budget).
import {
  Marque,
  type SigneMarque,
  type TonMarque,
} from "@/components/admin/Statut";
import type { VueDepense } from "@/server/projet/budget/lectures";

export type EtatDepense =
  "attente" | "seconde" | "approuvee" | "payee" | "annulee";

export const ETATS_DEPENSE: readonly EtatDepense[] = [
  "attente",
  "seconde",
  "approuvee",
  "payee",
  "annulee",
];

export const LIBELLES_ETAT_DEPENSE: Record<EtatDepense, string> = {
  attente: "En attente d’approbation",
  seconde: "En attente de la seconde approbation (administrateur)",
  approuvee: "Approuvée",
  payee: "Payée",
  annulee: "Annulée",
};

export function etatDepense({
  annulation,
  statut,
  valideeLe,
  administrateurRequis,
}: Pick<
  VueDepense,
  "annulation" | "statut" | "valideeLe" | "administrateurRequis"
>): EtatDepense {
  if (annulation) return "annulee";
  if (statut === "PAYEE") return "payee";
  if (valideeLe) return "approuvee";
  return administrateurRequis ? "seconde" : "attente";
}

const APPARENCES: Record<EtatDepense, { ton: TonMarque; signe: SigneMarque }> =
  {
    attente: { ton: "eau", signe: "horloge" },
    seconde: { ton: "jaune", signe: "attention" },
    approuvee: { ton: "bleu", signe: "coche" },
    payee: { ton: "terre", signe: "coche" },
    annulee: { ton: "barre", signe: "barre" },
  };

/** Libellés raccourcis pour la liste des dépenses, où la place manque sur téléphone. */
const LIBELLES_COURTS: Partial<Record<EtatDepense, string>> = {
  seconde: "Seconde approbation attendue",
};

export function MarqueDepense({ etat, court = false }: { etat: EtatDepense; court?: boolean }) {
  return (
    <Marque {...APPARENCES[etat]}>
      {(court && LIBELLES_COURTS[etat]) || LIBELLES_ETAT_DEPENSE[etat]}
    </Marque>
  );
}
