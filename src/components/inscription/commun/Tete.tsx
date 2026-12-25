import type { ReactNode } from "react";

import { Presquile, type Scene } from "@/components/inscription/parcours/Decor";
import { Titre } from "@/components/ui/Titre";

import styles from "./Tete.module.css";

/** Tête d’un écran hors des étapes : le titre, et une presqu’île du plan au bord droit. */
export function Tete({
  titre,
  scene,
  children,
}: {
  titre: string;
  scene: Scene;
  children?: ReactNode;
}) {
  return (
    <div className={styles.tete}>
      <div className={styles.textes}>
        <Titre niveau={1} taille="m" tabIndex={-1} data-titre className={styles.titre}>
          {titre}
        </Titre>
        {children}
      </div>
      <Presquile scene={scene} />
    </div>
  );
}

/** La référence, une seule fois par écran, sélectionnable d’un geste. */
export function ReferenceTete({ reference }: { reference: string }) {
  return (
    <p className={styles.reference}>
      Référence <span className={styles.code}>{reference}</span>
    </p>
  );
}
