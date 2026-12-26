import type { CSSProperties } from "react";

import { formes } from "@/components/ui/Rivage.formes";

import styles from "./Portrait.module.css";

const ILES = ["ileA", "ileB"] as const;
const adresse = (photoId: string, taille: 160 | 480 | 960) =>
  `/api/profils/photo/${photoId}?taille=${taille}`;

/** À poser une fois dans la page, avant les portraits : les tracés d’île qu’ils partagent. */
export function TracesPortraits() {
  return (
    <svg className={styles.traces} aria-hidden="true" focusable="false">
      <defs>
        {ILES.map((ile) => (
          // Un contour éventuel garde son épaisseur quelle que soit la taille du portrait.
          <path
            key={ile}
            id={`portrait-${ile}`}
            d={formes[ile].plein}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </defs>
    </svg>
  );
}

/**
 * Une photo posée sur son île. Même cadre et même rivage pour toutes : c’est ce qui accorde
 * des photos prises et cadrées différemment. `<img>` et non `next/image` : l’optimiseur
 * garderait la photo d’un profil retiré.
 */
export function Portrait({
  photoId,
  nom,
  rang,
  sizes,
  className,
}: {
  photoId: string;
  nom: string;
  /** Fait varier le dessin de l’île d’un portrait à l’autre. */
  rang: number;
  sizes: string;
  className?: string;
}) {
  const ile = ILES[rang % ILES.length];
  const { cadre } = formes[ile];
  return (
    <span
      className={[styles.portrait, styles[`galet${rang % 3}`], className ?? ""].join(" ").trim()}
      style={{ "--tour": `${(rang % 4) * 90}deg` } as CSSProperties}
    >
      <svg
        viewBox={cadre.join(" ")}
        preserveAspectRatio="none"
        className={styles.ile}
        aria-hidden="true"
        focusable="false"
      >
        <use href={`#portrait-${ile}`} />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={adresse(photoId, 480)}
        srcSet={([160, 480, 960] as const)
          .map((taille) => `${adresse(photoId, taille)} ${taille}w`)
          .join(", ")}
        sizes={sizes}
        width={480}
        height={480}
        loading="lazy"
        decoding="async"
        alt={nom}
        className={styles.photo}
      />
    </span>
  );
}
