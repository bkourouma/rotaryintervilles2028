import type { HTMLAttributes, ReactNode } from "react";

import styles from "./ListeFaits.module.css";
import { typographier } from "./Texte.typo";

export interface Fait {
  terme: string;
  fait: ReactNode;
}

export interface PropsListeFaits extends HTMLAttributes<HTMLDListElement> {
  faits: readonly Fait[];
  taille?: "normal" | "grand";
}

/** Paires terme et valeur (ville, période, tarif, contact…). */
export function ListeFaits({ faits, taille = "normal", className, ...reste }: PropsListeFaits) {
  return (
    <dl
      {...reste}
      className={[styles.liste, taille === "grand" ? styles.grand : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
    >
      {faits.map(({ terme, fait }) => (
        <div key={terme}>
          <dt className={styles.terme}>{typographier(terme)}</dt>
          <dd className={styles.fait}>{typographier(fait)}</dd>
        </div>
      ))}
    </dl>
  );
}
