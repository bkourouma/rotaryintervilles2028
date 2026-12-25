import type { ReactNode } from "react";

import {
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_STATUT_PAIEMENT,
  type StatutDossier,
  type StatutPaiement,
} from "@/server/validation/constantes";

import styles from "./Statut.module.css";

const TRACES = {
  coche: "M3.5 9.5l4 4 7-9",
  croix: "M4.5 4.5l9 9M13.5 4.5l-9 9",
  attention: "M9 4v6M9 14v.01",
  horloge: "M9 4v5.5l3.5 2",
  barre: "M4 9h10",
  fleche: "M3 9h12M10 4l5 5-5 5",
  plus: "M9 4v10M4 9h10",
  egal: "M4 6.5h10M4 11.5h10",
} as const;

export type SigneMarque = keyof typeof TRACES;
export type TonMarque = "terre" | "jaune" | "corail" | "bleu" | "eau" | "barre";

interface PropsMarque {
  /** `eau` : contour plein ; `barre` : contour pointillé, pour ce qui est clos sans suite. */
  ton: TonMarque;
  signe: SigneMarque;
  children: ReactNode;
}

/** Repère court : un signe, un libellé, un aplat. La couleur ne dit jamais rien seule. */
export function Marque({ ton, signe, children }: PropsMarque) {
  return (
    <span className={`${styles.marque} ${styles[ton]}`}>
      <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <path d={TRACES[signe]} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

type Apparence = Omit<PropsMarque, "children">;

const INSCRIPTION: Record<StatutDossier, Apparence> = {
  EN_ATTENTE_PAIEMENT: { ton: "eau", signe: "horloge" },
  PAIEMENT_A_VERIFIER: { ton: "jaune", signe: "attention" },
  PAYE: { ton: "terre", signe: "coche" },
  ANNULE: { ton: "barre", signe: "barre" },
};

const PAIEMENT: Record<StatutPaiement, Apparence> = {
  INITIE: { ton: "bleu", signe: "fleche" },
  A_VERIFIER: { ton: "jaune", signe: "attention" },
  CONFIRME: { ton: "terre", signe: "coche" },
  ECHOUE: { ton: "corail", signe: "croix" },
  ANNULE: { ton: "barre", signe: "barre" },
};

/** Statut d’un dossier ou d’une inscription de club. */
export function StatutInscription({ statut }: { statut: StatutDossier }) {
  return <Marque {...INSCRIPTION[statut]}>{LIBELLES_STATUT_DOSSIER[statut]}</Marque>;
}

/** Statut d’un paiement. */
export function StatutDuPaiement({ statut }: { statut: StatutPaiement }) {
  return <Marque {...PAIEMENT[statut]}>{LIBELLES_STATUT_PAIEMENT[statut]}</Marque>;
}
