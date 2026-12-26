import Link from "next/link";

import styles from "./Segments.module.css";

export interface Segment {
  cle: string;
  libelle: string;
  href: string;
}

interface PropsSegments {
  /** Nom de la navigation pour les lecteurs d’écran. */
  nom: string;
  /** Le nom s’affiche aussi, devant les choix. */
  visible?: boolean;
  segments: readonly Segment[];
  courant: string;
  /** « page » pour des pages distinctes, « true » pour un réglage de la même page. */
  repere?: "page" | "true";
}

/** Choix exclusif par liens, sur une rangée : la vue, le regroupement. */
export function Segments({ nom, visible, segments, courant, repere = "page" }: PropsSegments) {
  return (
    <nav aria-label={nom} className={styles.segments}>
      {visible ? <span aria-hidden="true">{nom}</span> : null}
      <ul role="list">
        {segments.map(({ cle, libelle, href }) => (
          <li key={cle}>
            <Link href={href} prefetch={false} aria-current={cle === courant ? repere : undefined}>
              {libelle}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
