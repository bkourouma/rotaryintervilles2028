import { Cabosse } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { piliers } from "@/content/piliers";

import { raison } from "./raisons";
import styles from "./OrBrun.module.css";

const agroforesterie = piliers.find((pilier) => pilier.numero === 2);

export function OrBrun() {
  return (
    <Lobe couleur="lilas" rive="C" className={styles.orBrun} aria-labelledby="titre-or-brun">
      <Cabosse className={styles.cabosse} />
      <div className={styles.texte}>
        <Titre niveau={2} taille="xl" id="titre-or-brun">
          L’or brun
        </Titre>
        <Texte taille="l">{raison("cacao").texte}</Texte>
        {agroforesterie ? <Texte taille="l">{agroforesterie.description}</Texte> : null}
        <Capsule href="/programme#jeudi">Voir le jeudi</Capsule>
      </div>
    </Lobe>
  );
}
