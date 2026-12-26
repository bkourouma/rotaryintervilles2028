import { Lobe } from "@/components/ui/Lobe";
import { chiffresCles } from "@/content/evenement";

import { Appel } from "./Appel";
import styles from "./Chiffres.module.css";

export function Chiffres() {
  return (
    <Lobe rive="B" riveMiroir className={styles.chiffres} aria-labelledby="titre-chiffres">
      <h2 id="titre-chiffres" className="lecteur-seul">
        Les Intervilles en chiffres
      </h2>
      <ul role="list" className={styles.liste}>
        {chiffresCles.map(({ valeur, libelle }, rang) => {
          const contenu = (
            <>
              <span className={styles.valeur}>{valeur} </span>
              <span className={styles.libelle}>{libelle}</span>
            </>
          );
          return (
            <li key={libelle} className={styles.chiffre}>
              {rang === 1 ? (
                <Lobe as="div" forme="ile" couleur="eau" className={styles.lac}>
                  {contenu}
                </Lobe>
              ) : (
                contenu
              )}
            </li>
          );
        })}
      </ul>
      <Appel className={styles.actions} />
    </Lobe>
  );
}
