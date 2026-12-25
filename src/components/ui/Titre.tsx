import type { HTMLAttributes, ReactNode } from "react";

import { typographier } from "./Texte.typo";
import styles from "./Titre.module.css";

export interface PropsTitre extends HTMLAttributes<HTMLHeadingElement> {
  niveau: 1 | 2 | 3 | 4;
  /** Taille visuelle, indépendante du niveau. Par défaut : l, l, s, s. */
  taille?: "s" | "m" | "l" | "xl";
  children: ReactNode;
}

const TAILLES = { 1: "l", 2: "l", 3: "s", 4: "s" } as const;

export function Titre({ niveau, taille, className, children, ...reste }: PropsTitre) {
  const Balise = `h${niveau}` as const;
  return (
    <Balise
      {...reste}
      className={[styles.titre, styles[taille ?? TAILLES[niveau]], className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      {typographier(children)}
    </Balise>
  );
}
