// Barres en aplats, mois par mois. Décoratif pour les lecteurs d’écran : le tableau qui suit
// donne les mêmes mois avec leurs montants.
import type { BarresMois } from "./logique";
import styles from "./Tresorerie.module.css";

export function Graphique({ mois }: { mois: readonly BarresMois[] }) {
  return (
    <div aria-hidden="true" className={styles.graphique}>
      <p className={styles.legende}>
        <span>
          <i className={styles.entree} /> Encaissements (barre du haut)
        </span>
        <span>
          <i className={styles.sortie} /> Décaissements (barre du bas)
        </span>
      </p>
      <ul>
        {mois.map(({ mois: cle, libelle, encaissements, decaissements }) => (
          <li key={cle}>
            <span>{libelle}</span>
            <span className={styles.pistes}>
              <span className={styles.piste}>
                {encaissements > 0 ? (
                  <i className={styles.entree} style={{ width: `${encaissements}%` }} />
                ) : null}
              </span>
              <span className={styles.piste}>
                {decaissements > 0 ? (
                  <i className={styles.sortie} style={{ width: `${decaissements}%` }} />
                ) : null}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
