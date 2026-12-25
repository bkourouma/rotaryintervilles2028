import type { HTMLAttributes, ReactNode } from "react";

import styles from "./Etiquette.module.css";
import { typographier } from "./Texte.typo";

export interface PropsEtiquette extends HTMLAttributes<HTMLSpanElement> {
  couleur?: "bleu" | "corail" | "jaune" | "lilas" | "terre" | "eau";
  children: ReactNode;
}

/** Repère court, non cliquable. */
export function Etiquette({ couleur = "bleu", className, children, ...reste }: PropsEtiquette) {
  return (
    <span
      {...reste}
      className={[styles.etiquette, styles[couleur], className ?? ""].filter(Boolean).join(" ")}
    >
      {typographier(children)}
    </span>
  );
}
