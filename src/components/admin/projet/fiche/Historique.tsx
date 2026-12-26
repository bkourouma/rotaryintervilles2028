import { espacer } from "@/components/ui/Texte.typo";
import type { EntreeHistorique } from "@/server/projet/lectures/detail";

import { formatDateHeure } from "../../format";
import styles from "./Fiche.module.css";
import { HISTORIQUE_VISIBLE, phraseHistorique } from "./phrases";

function Entrees({ entrees }: { entrees: readonly EntreeHistorique[] }) {
  return (
    <ol className={styles.historique}>
      {entrees.map((entree) => (
        <li key={entree.id}>
          <p>{espacer(phraseHistorique(entree))}</p>
          <time dateTime={entree.le.toISOString()}>{formatDateHeure(entree.le)}</time>
        </li>
      ))}
    </ol>
  );
}

/** Du plus récent au plus ancien ; au-delà de quelques entrées, replié. */
export function Historique({ entrees }: { entrees: readonly EntreeHistorique[] }) {
  if (entrees.length === 0) return <p>Aucun changement enregistré.</p>;
  const anciennes = entrees.slice(HISTORIQUE_VISIBLE);
  return (
    <div className={styles.pile}>
      <Entrees entrees={entrees.slice(0, HISTORIQUE_VISIBLE)} />
      {anciennes.length > 0 ? (
        <details className={styles.mentions}>
          <summary>Voir les changements plus anciens ({anciennes.length})</summary>
          <Entrees entrees={anciennes} />
        </details>
      ) : null}
    </div>
  );
}
