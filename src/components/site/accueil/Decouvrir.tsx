import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Rivage } from "@/components/ui/Rivage";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { patrimoine } from "@/content/patrimoine";

import { RocheElephant, Singe } from "../Illustrations";
import { decouperEnPlans } from "./decouperEnPlans";
import styles from "./Decouvrir.module.css";

export function Decouvrir() {
  return (
    <Lobe rive="B" className={styles.decouvrir} aria-labelledby="titre-decouvrir">
      <Titre niveau={2} id="titre-decouvrir" className={styles.titre}>
        À découvrir autour de Daloa
      </Titre>
      {decouperEnPlans(patrimoine).map((lieux, rang) => (
        <div
          key={rang}
          className={rang === 0 ? styles.plan : `${styles.plan} ${styles.planSuivant}`}
        >
          <Rivage
            forme="decouvrirMobile"
            couleur="eau"
            className={`${styles.lagune} ${styles.laguneMobile}`}
          />
          <Rivage
            forme="decouvrirTablette"
            couleur="eau"
            className={`${styles.lagune} ${styles.laguneTablette}`}
          />
          <Rivage
            forme="decouvrirBureau"
            couleur="eau"
            className={`${styles.lagune} ${styles.laguneBureau}`}
          />
          {rang === 0 ? <RocheElephant className={styles.elephant} /> : null}
          <ul role="list">
            {lieux.map((site) => (
              <li key={site.nom} className={styles.lieu}>
                <span className={styles.repere} aria-hidden="true">
                  <svg viewBox="0 0 18 18">
                    <path d="M9 16C5.5 12.2 4 9.8 4 7.2a5 5 0 0 1 10 0C14 9.8 12.5 12.2 9 16Z" />
                  </svg>
                </span>
                <Titre niveau={3} className={styles.nom}>
                  {site.nom}
                </Titre>
                <Texte className={styles.description}>{site.description}</Texte>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className={styles.suite}>
        <Singe className={styles.singe} />
        <Capsule href="/daloa" taille="l">
          Découvrir Daloa
        </Capsule>
      </div>
    </Lobe>
  );
}
