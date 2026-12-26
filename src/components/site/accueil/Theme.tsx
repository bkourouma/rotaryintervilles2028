import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { evenement } from "@/content/evenement";
import { piliers } from "@/content/piliers";

import { Cabosse } from "../Illustrations";
import styles from "./Theme.module.css";

export function Theme() {
  return (
    <Lobe rive="A" className={styles.theme} aria-labelledby="titre-theme">
      <Titre niveau={2} id="titre-theme" className={styles.titre}>
        {evenement.theme}
      </Titre>
      <Cabosse className={styles.cabosse} />
      <ul role="list" className={styles.piliers}>
        {piliers.map((pilier) => (
          <li key={pilier.numero} className={styles.pilier}>
            <Titre niveau={3} taille="m">
              {pilier.titre}
            </Titre>
            <Texte>{pilier.resumeCourt ?? pilier.description}</Texte>
          </li>
        ))}
      </ul>
    </Lobe>
  );
}
