import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { argumentsPartenariat } from "@/content/partenariat";

import styles from "./Partenaires.module.css";

/**
 * Assemble des points courts en une phrase : « A, b et c. » Si l’avant-dernier point contient
 * déjà « et », la liste se termine par une virgule, pour ne pas enchaîner « a et b et c ».
 */
function enPhrase(points: readonly string[]): string {
  const suite = points.map((point, rang) =>
    // Les noms propres (Village, Grande Caravane…) n’ouvrent que le premier point.
    rang === 0 ? point : point.charAt(0).toLowerCase() + point.slice(1),
  );
  const dernier = suite.pop();
  if (suite.length === 0) return `${dernier}.`;
  const liaison = suite[suite.length - 1].includes(" et ") ? ", " : " et ";
  return `${suite.join(", ")}${liaison}${dernier}.`;
}

/** Les chiffres (délégués, clubs, jours) ont leur propre section, juste après. */
const estUnChiffre = (point: string) => /^\d/.test(point);

export function Partenaires() {
  return (
    <Lobe couleur="jaune" rive="C" className={styles.partenaires} aria-labelledby="titre-partenaires">
      <Titre niveau={2} id="titre-partenaires">
        Devenir partenaire
      </Titre>
      <ul role="list" className={styles.arguments}>
        {argumentsPartenariat.map((argument) => (
          <li key={argument.titre} className={styles.argument}>
            <Titre niveau={3} taille="m">
              {argument.titre}
            </Titre>
            <Texte>{enPhrase(argument.points.filter((point) => !estUnChiffre(point)))}</Texte>
          </li>
        ))}
      </ul>
      <Capsule href="/partenaires" couleur="lilas" taille="l" className={styles.suite}>
        Voir les formats
      </Capsule>
    </Lobe>
  );
}
