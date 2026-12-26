import { SansScript } from "@/components/inscription/commun/SansScript";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import styles from "./Parcours.module.css";

/** Écran rendu par le serveur : sans étape affirmée, à la place exacte du parcours. */
export function Attente() {
  return (
    <div className={styles.attente}>
      <Titre niveau={1} taille="m">
        Inscription
      </Titre>
      <SansScript sujet="L’inscription en ligne" />
      <div className={styles.chargement} data-avec-script>
        <Texte role="status">Ouverture de votre inscription…</Texte>
      </div>
    </div>
  );
}
