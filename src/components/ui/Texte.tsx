import type { ElementType, HTMLAttributes, ReactNode } from "react";

import styles from "./Texte.module.css";
import { typographier } from "./Texte.typo";

export interface PropsTexte extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  taille?: "s" | "m" | "l";
  /** Interligne serré, pour deux ou trois lignes. */
  serre?: boolean;
  children: ReactNode;
}

export function Texte({
  as: Balise = "p",
  taille = "m",
  serre = false,
  className,
  children,
  ...reste
}: PropsTexte) {
  return (
    <Balise
      {...reste}
      className={[styles.texte, styles[taille], serre ? styles.serre : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      {typographier(children)}
    </Balise>
  );
}
