import type { ReactNode } from "react";

import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { formes } from "@/components/ui/Rivage.formes";

import styles from "./EtatVide.module.css";

interface PropsEtatVide {
  titre: string;
  /** La suite utile : pourquoi c’est vide, ce qui le remplira. */
  children: ReactNode;
  /** Une ou deux `Capsule`. */
  actions?: ReactNode;
  /** Dessin du site (`@/components/site/Illustrations`), posé sur une île. */
  illustration?: ReactNode;
  /** 1 si l’état vide remplace toute la page. */
  niveau?: 1 | 2;
}

export function EtatVide({ titre, children, actions, illustration, niveau = 2 }: PropsEtatVide) {
  return (
    <section className={styles.vide}>
      {illustration ? (
        <div className={styles.ile}>
          <svg
            viewBox={formes.ileA.cadre.join(" ")}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <path d={formes.ileA.plein} />
          </svg>
          {illustration}
        </div>
      ) : null}
      <div className={styles.texte}>
        <Titre niveau={niveau} taille={niveau === 1 ? "l" : "m"}>
          {titre}
        </Titre>
        <Texte as="div">{children}</Texte>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </section>
  );
}
