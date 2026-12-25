import { Antilope } from "@/components/site/Illustrations";
import { Etiquette } from "@/components/ui/Etiquette";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { evenement } from "@/content/evenement";

import { raison } from "./raisons";
import styles from "./Pourquoi.module.css";

const raisons = [raison("ville"), raison("position"), raison("agrobusiness")];

export function Pourquoi() {
  return (
    <Lobe rive="B" className={styles.pourquoi} aria-labelledby="titre-pourquoi">
      <div className={styles.troupeau}>
        <Antilope className={`${styles.bete} ${styles.loin}`} />
        <Antilope className={`${styles.bete} ${styles.petite}`} />
        <Antilope className={`${styles.bete} ${styles.moyenne}`} />
        <Antilope className={`${styles.bete} ${styles.grande}`} />
        <Etiquette couleur="jaune" className={styles.salut}>
          {evenement.accueil}
        </Etiquette>
      </div>

      <Titre niveau={2} id="titre-pourquoi" className={styles.titre}>
        Pourquoi Daloa
      </Titre>
      <ul role="list" className={styles.raisons}>
        {raisons.map(({ code, titre, texte }) => (
          <li key={code} className={styles.raison}>
            <Titre niveau={3} taille="m">
              {titre}
            </Titre>
            <Texte taille="l">{texte}</Texte>
          </li>
        ))}
      </ul>
    </Lobe>
  );
}
