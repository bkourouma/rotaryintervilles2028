"use client";

import { useEffect, useId, useRef } from "react";

import { formes, type NomForme } from "./Rivage.formes";
import { interpoler, suivre } from "./Rivage.moteur";
import styles from "./Rivage.module.css";

export type CouleurAplat = "terre" | "eau" | "jaune" | "lilas" | "corail" | "bleu" | "blanc";

export interface PropsRivage {
  forme: NomForme;
  couleur?: CouleurAplat;
  /** Étire le tracé au cadre du parent ; sinon les proportions sont gardées. */
  etire?: boolean;
  /** Retourne la forme de gauche à droite. */
  miroir?: boolean;
  /** Texte posé sur le tracé, à partir du bord gauche. */
  signature?: { texte: string; corps: number; debut: number };
  className?: string;
}

/**
 * Le rivage : un aplat dont le défilement redessine le tracé.
 * Rendu posé dès le serveur ; immobile si l’utilisateur demande moins de mouvement.
 */
export function Rivage({
  forme,
  couleur = "terre",
  etire = false,
  miroir = false,
  signature,
  className,
}: PropsRivage) {
  const svg = useRef<SVGSVGElement>(null);
  const chemin = useRef<SVGPathElement>(null);
  const identifiant = useId();
  const { cadre, plein } = formes[forme];

  useEffect(() => {
    const requete = window.matchMedia("(prefers-reduced-motion: reduce)");
    let arreter: (() => void) | null = null;

    const accorder = () => {
      arreter?.();
      arreter = null;
      if (requete.matches || !svg.current || !chemin.current) return;
      arreter = suivre({
        svg: svg.current,
        chemin: chemin.current,
        tracer: interpoler(formes[forme].retrait, formes[forme].plein),
        avancee: 1,
        vitesse: 0,
      });
    };

    accorder();
    requete.addEventListener("change", accorder);
    return () => {
      requete.removeEventListener("change", accorder);
      arreter?.();
    };
  }, [forme]);

  return (
    <svg
      ref={svg}
      viewBox={cadre.join(" ")}
      preserveAspectRatio={etire ? "none" : "xMidYMid meet"}
      className={[styles.rivage, miroir ? styles.miroir : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      aria-hidden="true"
      focusable="false"
    >
      <path ref={chemin} id={identifiant} className={styles[couleur]} d={plein} />
      {signature ? (
        <text className={styles.signature} fontSize={signature.corps} dy={signature.corps * -0.34}>
          <textPath href={`#${identifiant}`} startOffset={signature.debut}>
            {signature.texte}
          </textPath>
        </text>
      ) : null}
    </svg>
  );
}
