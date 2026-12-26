import { Etiquette } from "@/components/ui/Etiquette";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { actionInteretPublic } from "@/content/causes";
import { programme } from "@/content/programme";
import { tempsForts } from "@/content/tempsForts";

import { ArbreOmbrage, Reins } from "../Illustrations";
import styles from "./ActionPublique.module.css";

const jour = (code: string) => programme.find((j) => j.code === code)?.jour;
const agroforesterie = tempsForts.find((temps) => temps.titre === "Sortie agroforesterie");

export function ActionPublique() {
  return (
    <Lobe couleur="eau" rive="C" className={styles.section} aria-labelledby="titre-action">
      <Lobe as="div" forme="gauche" couleur="lilas" className={styles.depistage}>
        <Titre niveau={2} id="titre-action" className={styles.titre}>
          {actionInteretPublic.titre}
        </Titre>
        <div className={styles.texte}>
          <Etiquette couleur="corail">{jour("mercredi")}</Etiquette>
          <Texte taille="l">{actionInteretPublic.description}</Texte>
        </div>
        <Reins className={styles.reins} />
      </Lobe>
      {agroforesterie ? (
        <Lobe as="div" forme="droite" couleur="jaune" className={styles.arbres}>
          <div className={styles.texte}>
            <Titre niveau={3} taille="m">
              {agroforesterie.titre}
            </Titre>
            <Etiquette couleur="bleu">{jour(agroforesterie.jour)}</Etiquette>
            <Texte taille="l">{agroforesterie.description}</Texte>
          </div>
          <ArbreOmbrage className={styles.arbre} />
        </Lobe>
      ) : null}
    </Lobe>
  );
}
