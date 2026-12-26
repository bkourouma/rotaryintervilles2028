import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { A_VENIR } from "@/content/commun";
import { circuitsDecouverte } from "@/content/patrimoine";

import styles from "./Circuits.module.css";

export function Circuits() {
  return (
    <Lobe couleur="jaune" rive="B" riveMiroir className={styles.circuits} aria-labelledby="titre-circuits">
      <Titre niveau={2} id="titre-circuits">
        Circuits de découverte
      </Titre>
      <div className={styles.texte}>
        <Texte taille="l">{circuitsDecouverte}</Texte>
        <Texte taille="l">{`Détails des circuits : ${A_VENIR}.`}</Texte>
      </div>
    </Lobe>
  );
}
