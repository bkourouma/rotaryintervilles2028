import { Reins } from "@/components/site/Illustrations";
import { Etiquette } from "@/components/ui/Etiquette";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { actionInteretPublic, causes, commissionScientifique } from "@/content/causes";

import styles from "./Causes.module.css";

/** Une couleur par cause prioritaire : les étiquettes se repèrent d’une activité à l’autre. */
const COULEUR_CAUSE: Record<string, "bleu" | "jaune" | "corail"> = {
  "Prévention et traitement des maladies": "bleu",
  Environnement: "jaune",
  "Construction de la paix et prévention des conflits": "corail",
};

export function Causes() {
  return (
    <Lobe rive="B" riveMiroir className={styles.causes} aria-labelledby="titre-causes">
      <Titre niveau={2} id="titre-causes" className={styles.titre}>
        Un programme humanitaire et scientifique
      </Titre>

      <Lobe as="div" forme="gauche" couleur="lilas" className={styles.action}>
        <div className={styles.bloc}>
          <Titre niveau={3} taille="m">
            {actionInteretPublic.titre}
          </Titre>
          <Texte taille="l">{actionInteretPublic.description}</Texte>
        </div>
        <Reins className={styles.reins} />
      </Lobe>

      <Texte taille="l" className={styles.intro}>
        Chaque activité répond à une ou plusieurs causes prioritaires du Rotary International.
      </Texte>
      <ul role="list" className={styles.fiches}>
        {causes.map(({ activite, volet, causesRI }) => (
          <li key={activite} className={styles.fiche}>
            <Titre niveau={3} taille="m">
              {activite}
            </Titre>
            <Texte taille="l" serre>
              {volet}
            </Texte>
            <ul role="list" className={styles.etiquettes} aria-label="Causes prioritaires">
              {causesRI.map((cause) => (
                <li key={cause}>
                  <Etiquette couleur={COULEUR_CAUSE[cause] ?? "eau"} className={styles.cause}>
                    {cause}
                  </Etiquette>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <Lobe as="div" forme="droite" couleur="eau" className={styles.science}>
        <Titre niveau={3} taille="m">
          Commission scientifique
        </Titre>
        <ul role="list" className={styles.travaux}>
          {commissionScientifique.map((travail) => (
            <Texte as="li" key={travail} taille="l" serre>
              {travail}
            </Texte>
          ))}
        </ul>
      </Lobe>
    </Lobe>
  );
}
