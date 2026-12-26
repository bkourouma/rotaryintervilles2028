import Link from "next/link";

import type { Miette } from "./arbre";
import styles from "./Bibliotheque.module.css";

export function FilAriane({ miettes }: { miettes: readonly Miette[] }) {
  return (
    <nav aria-label="Fil d’Ariane" className={styles.ariane}>
      <ol>
        {miettes.map(({ libelle, href }, rang) => (
          <li key={href ?? rang}>
            {href ? (
              <Link href={href}>{libelle}</Link>
            ) : (
              <span aria-current="page">{libelle}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
