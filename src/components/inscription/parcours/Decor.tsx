import type { ComponentType } from "react";

import {
  Antilope,
  ArbreOmbrage,
  Cabosse,
  RocheElephant,
  Singe,
} from "@/components/site/Illustrations";
import { Rivage, type CouleurAplat } from "@/components/ui/Rivage";

import styles from "./Decor.module.css";
import type { Etape } from "./etat";

export type Scene = "antilope" | "singe" | "cabosse" | "arbre" | "roche";

export const DESSINS: Record<Scene, ComponentType<{ className?: string }>> = {
  antilope: Antilope,
  singe: Singe,
  cabosse: Cabosse,
  arbre: ArbreOmbrage,
  roche: RocheElephant,
};

const COULEURS: Record<Scene, CouleurAplat> = {
  antilope: "terre",
  singe: "lilas",
  cabosse: "terre",
  arbre: "jaune",
  roche: "lilas",
};

const SCENES: Record<Etape, Scene> = {
  1: "antilope",
  2: "singe",
  3: "cabosse",
  4: "arbre",
  5: "roche",
  6: "antilope",
};

/** Presqu’île accrochée au bord droit, avec un repère du plan. Décoratif. */
export function Presquile({ scene, forme = "A" }: { scene: Scene; forme?: "A" | "B" }) {
  const Dessin = DESSINS[scene];
  return (
    <div className={styles.decor} aria-hidden="true">
      <Rivage
        forme={`presquile${forme}`}
        couleur={COULEURS[scene]}
        miroir
        etire
        className={styles.aplat}
      />
      <Dessin className={styles.dessin} />
    </div>
  );
}

/** Un repère du plan par étape. */
export function Decor({ etape }: { etape: Etape }) {
  return <Presquile scene={SCENES[etape]} forme={etape % 2 ? "A" : "B"} />;
}
