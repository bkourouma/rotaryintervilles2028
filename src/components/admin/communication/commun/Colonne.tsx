import type { ReactNode } from "react";

import styles from "./Colonne.module.css";

/**
 * Colonne d’une page du lot : en-tête, bandeau et contenu à la même largeur maximale, prise
 * dans « Tailles de la version outil » (en rem).
 */
export function Colonne({ largeur, children }: { largeur: 40 | 44 | 56 | 64; children: ReactNode }) {
  return <div className={styles[`l${largeur}`]}>{children}</div>;
}
