// Quelques montants nommés, côte à côte au large, l’un sous l’autre sur téléphone.
import { Montant } from "@/components/admin/Valeurs";

import styles from "./Tresorerie.module.css";

export function Chiffres({
  chiffres,
  fort = false,
}: {
  chiffres: readonly { terme: string; valeur: number }[];
  /** L’aplat jaune : un seul par écran. */
  fort?: boolean;
}) {
  return (
    <dl className={fort ? `${styles.chiffres} ${styles.fort}` : styles.chiffres}>
      {chiffres.map(({ terme, valeur }) => (
        <div key={terme}>
          <dt>{terme}</dt>
          <dd>
            <Montant valeur={valeur} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
