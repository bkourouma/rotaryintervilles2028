import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { navettes, securiteSante } from "@/content/hebergement";
import { sites } from "@/content/programme";

import { Paillotes } from "./Dessins";
import styles from "./Village.module.css";

const [village, ...autresLieux] = sites;

export function Village() {
  return (
    <Lobe
      id="village"
      couleur="jaune"
      rive="C"
      riveMiroir
      className={styles.village}
      aria-labelledby="titre-village"
    >
      <Titre niveau={2} id="titre-village" className={styles.titre}>
        {village.nom}
      </Titre>
      <Paillotes className={styles.paillotes} />
      <div className={styles.texte}>
        <Texte taille="l">{`${village.usage}.`}</Texte>
        <Capsule href="/partenaires" couleur="lilas">
          Demander un stand
        </Capsule>
      </div>

      <div className={styles.lieux}>
        <Titre niveau={3} taille="m">
          Les autres lieux
        </Titre>
        <ListeFaits
          className={styles.liste}
          faits={autresLieux.map(({ nom, usage }) => ({ terme: nom, fait: `${usage}.` }))}
        />
      </div>
      <div className={styles.lieux}>
        <Titre niveau={3} taille="m">
          Sur place, chaque jour
        </Titre>
        <ListeFaits
          className={styles.liste}
          faits={[
            { terme: "Navettes", fait: navettes },
            { terme: "Santé et sécurité", fait: securiteSante },
          ]}
        />
      </div>
    </Lobe>
  );
}
