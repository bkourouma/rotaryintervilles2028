import { Capsule } from "@/components/ui/Capsule";

import styles from "./Pagination.module.css";

export interface PropsPagination {
  page: number;
  pages: number;
  /** Adresse d’une page ; voir `construireLien`. */
  lien: (page: number) => string;
}

/** Pagination par liens. Rien à afficher s’il n’y a qu’une page. */
export function Pagination({ page, pages, lien }: PropsPagination) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Pages" className={styles.pagination}>
      {page > 1 ? (
        <Capsule
          href={lien(page - 1)}
          rel="prev"
          couleur="lilas"
          icone="retour"
          className={styles.lien}
        >
          Précédente
        </Capsule>
      ) : null}
      <p>
        Page {page} sur {pages}
      </p>
      {page < pages ? (
        <Capsule href={lien(page + 1)} rel="next" couleur="lilas" className={styles.lien}>
          Suivante
        </Capsule>
      ) : null}
    </nav>
  );
}
