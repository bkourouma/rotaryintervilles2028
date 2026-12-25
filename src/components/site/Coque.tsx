import type { ReactNode } from "react";

import styles from "./Coque.module.css";
import { EnTete } from "./EnTete";
import { ID_CONTENU, LienEvitement } from "./LienEvitement";
import { PiedDePage } from "./PiedDePage";

/** Coque commune : lien d’évitement, en-tête, contenu principal, pied de page. */
export function Coque({ children }: { children: ReactNode }) {
  return (
    <>
      <LienEvitement />
      <EnTete />
      <main id={ID_CONTENU} tabIndex={-1} className={styles.contenu}>
        {children}
      </main>
      <PiedDePage />
    </>
  );
}
