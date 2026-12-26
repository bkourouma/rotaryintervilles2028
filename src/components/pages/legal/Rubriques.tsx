import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import type { Rubrique } from "@/content/legal";

import styles from "./Legal.module.css";

/** Colonne de lecture : un titre et ses paragraphes par rubrique. */
export function Rubriques({ rubriques }: { rubriques: Rubrique[] }) {
  return rubriques.map((rubrique) => (
    <section key={rubrique.id} id={rubrique.id} className={styles.rubrique}>
      <Titre niveau={2} taille="s">
        {rubrique.titre}
      </Titre>
      {rubrique.paragraphes.map((paragraphe) => (
        <Texte key={paragraphe}>{paragraphe}</Texte>
      ))}
    </section>
  ));
}
