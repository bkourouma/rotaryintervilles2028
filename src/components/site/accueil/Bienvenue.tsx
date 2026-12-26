import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { evenement } from "@/content/evenement";

import styles from "./Bienvenue.module.css";

const [salut, ...suite] = evenement.accueil.split(/(?<=!) /);

export function Bienvenue() {
  return (
    <Lobe couleur="eau" rive="A" className={styles.bienvenue} aria-labelledby="titre-bienvenue">
      <Titre niveau={2} taille="xl" id="titre-bienvenue">
        <span className={styles.ligne}>{salut} </span>
        <span className={styles.ligne}>{suite.join(" ")}</span>
      </Titre>
      <Texte taille="l">{`${evenement.periode}. ${evenement.duree}.`}</Texte>
    </Lobe>
  );
}
