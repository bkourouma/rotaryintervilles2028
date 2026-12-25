import type { ReactNode } from "react";

import { typographier } from "@/components/ui/Texte.typo";

import styles from "./Repere.module.css";

/** Un lieu : le repère du plan et son nom. */
export function Repere({ children }: { children: ReactNode }) {
  return (
    <p className={styles.lieu}>
      <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <circle cx="9" cy="9" r="9" />
        <path d="M9 14.4C6.6 11.8 5.6 10.2 5.6 8.2a3.4 3.4 0 0 1 6.8 0C12.4 10.2 11.4 11.8 9 14.4Z" />
      </svg>
      <span className="lecteur-seul">{"Lieu\u00A0: "}</span>
      <span>{typographier(children)}</span>
    </p>
  );
}
