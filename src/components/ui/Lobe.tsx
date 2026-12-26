import type { ElementType, HTMLAttributes, ReactNode } from "react";

import styles from "./Lobe.module.css";
import { Rivage } from "./Rivage";

export type CouleurLobe = "terre" | "eau" | "jaune" | "lilas" | "blanc";

const FONDS: Record<CouleurLobe, string> = {
  terre: styles.fondTerre,
  eau: styles.fondEau,
  jaune: styles.fondJaune,
  lilas: styles.fondLilas,
  blanc: styles.fondBlanc,
};

export interface PropsLobe extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  couleur?: CouleurLobe;
  /**
   * « pleine » : terre d’un bord à l’autre, dont le rivage recouvre le bas de la section
   * précédente (à placer après un autre lobe plein ou une section qui réserve `--rive`) ;
   * « gauche » et « droite » : presqu’île accrochée à un bord du cadre ;
   * « ile » : aplat fermé.
   */
  forme?: "pleine" | "gauche" | "droite" | "ile";
  /** Dessin du rivage : A, B ou C pour une terre pleine, A ou B pour une île. */
  rive?: "A" | "B" | "C";
  /** Retourne le rivage d’une terre pleine de gauche à droite. */
  riveMiroir?: boolean;
  children: ReactNode;
}

/** Section du plan : un aplat de couleur bordé par son rivage. */
export function Lobe({
  as: Balise = "section",
  couleur = "terre",
  forme = "pleine",
  rive = "A",
  riveMiroir = false,
  className,
  children,
  ...reste
}: PropsLobe) {
  const pleine = forme === "pleine";
  const miroir = forme === "droite";
  const classes = [styles.lobe, styles[forme], pleine ? FONDS[couleur] : "", className ?? ""];

  return (
    <Balise {...reste} className={classes.filter(Boolean).join(" ")}>
      {pleine ? (
        <Rivage
          forme={`bord${rive}`}
          couleur={couleur}
          miroir={riveMiroir}
          etire
          className={styles.trace}
        />
      ) : forme === "ile" ? (
        <Rivage forme={rive === "B" ? "ileB" : "ileA"} couleur={couleur} etire className={styles.trace} />
      ) : (
        <>
          <Rivage
            forme="grandePresquile"
            couleur={couleur}
            etire
            miroir={miroir}
            className={`${styles.trace} ${styles.court}`}
          />
          <Rivage
            forme="grandePresquileLongue"
            couleur={couleur}
            etire
            miroir={miroir}
            className={`${styles.trace} ${styles.long}`}
          />
        </>
      )}
      {children}
    </Balise>
  );
}
