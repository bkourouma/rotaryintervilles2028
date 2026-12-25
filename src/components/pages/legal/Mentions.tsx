import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { editeur, rubriquesMentions } from "@/content/legal";

import styles from "./Legal.module.css";
import { Rubriques } from "./Rubriques";

export function Mentions() {
  return (
    <>
      <header className={styles.tete}>
        <Titre niveau={1}>Mentions légales</Titre>
        <Texte taille="l">Qui édite ce site, et ce qui reste à préciser.</Texte>
      </header>

      <Lobe couleur="lilas" rive="B" className={styles.identite} aria-labelledby="titre-editeur">
        <Titre niveau={2} id="titre-editeur">
          Le site
        </Titre>
        <ListeFaits faits={editeur} />
      </Lobe>

      <Lobe couleur="eau" rive="A" className={styles.lecture} aria-label="Précisions">
        <Rubriques rubriques={rubriquesMentions} />
        <div className={styles.actions}>
          <Capsule href="/confidentialite">Vos données</Capsule>
          <Capsule href="/contact" couleur="lilas">
            Écrire au comité
          </Capsule>
        </div>
      </Lobe>
    </>
  );
}
