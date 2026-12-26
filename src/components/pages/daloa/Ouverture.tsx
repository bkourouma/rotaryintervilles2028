import { Texte } from "@/components/ui/Texte";
import { evenement, origineSurnom } from "@/content/evenement";

import styles from "./Ouverture.module.css";

/** Premier écran : le nom de la ville et, sur la colline qui suit, son troupeau. */
export function Ouverture() {
  return (
    <section className={styles.ouverture} aria-labelledby="titre-daloa">
      <h1 id="titre-daloa" className={styles.titre}>
        <span>{evenement.ville}, </span>
        <span>
          la <span className={styles.ensemble}>{evenement.surnomVille}</span>
        </span>
      </h1>
      <div className={styles.texte}>
        <Texte taille="l">
          {`Au carrefour du ${evenement.region}, en ${evenement.pays}. ${origineSurnom}`}
        </Texte>
      </div>
    </section>
  );
}
