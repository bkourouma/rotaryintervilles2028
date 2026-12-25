import { Appel } from "@/components/site/accueil/Appel";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import styles from "./Inscription.module.css";

export function Inscription() {
  return (
    <Lobe couleur="eau" rive="B" className={styles.inscription} aria-labelledby="titre-inscription">
      <Titre niveau={2} taille="xl" id="titre-inscription">
        <span className={styles.insecable}>Rendez-vous</span> à Daloa{"\u00A0"}!
      </Titre>
      <Texte taille="l">Inscrivez-vous seul, ou inscrivez votre club.</Texte>
      <Appel className={styles.appel} />
    </Lobe>
  );
}
