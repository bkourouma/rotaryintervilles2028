import type { ReactNode } from "react";

import styles from "./BarreActions.module.css";

/**
 * Boutons d’une étape. Sur téléphone, la barre reste sous le pouce, bordée par un rivage à
 * l’encre. `statique` la laisse dans le flux : à employer quand ce qui passerait dessous doit
 * être vu en entier (un choix à faire, un montant à payer).
 */
export function BarreActions({
  statique = false,
  children,
}: {
  statique?: boolean;
  children: ReactNode;
}) {
  if (statique) return <div className={styles.barre}>{children}</div>;
  return (
    <div className={`${styles.barre} ${styles.collante}`} data-collante>
      <svg
        className={styles.rive}
        viewBox="0 0 390 14"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M-4 9C40 2 84 1 128 5C178 10 214 13 262 9C308 5 346 2 394 6L394 20L-4 20Z" />
      </svg>
      {children}
    </div>
  );
}
