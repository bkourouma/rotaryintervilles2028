import { Antilope } from "@/components/site/Illustrations";
import { Appel } from "@/components/site/accueil/Appel";
import { Etiquette } from "@/components/ui/Etiquette";
import { evenement } from "@/content/evenement";
import { horaires, programme } from "@/content/programme";

import { COULEUR_JOUR, rubans, type DessinRuban } from "./ruban";
import styles from "./Ouverture.module.css";

function Ruban({ dessin, className }: { dessin: DessinRuban; className: string }) {
  return (
    <svg viewBox={dessin.cadre} className={className} aria-hidden="true" focusable="false">
      {programme.toReversed().map(({ code }) => (
        <path
          key={code}
          d={dessin.traces[code]}
          pathLength={1}
          stroke={COULEUR_JOUR[code]}
          strokeWidth={dessin.epaisseur}
        />
      ))}
    </svg>
  );
}

/** Premier écran : la semaine entière, un ruban de cinq capsules qui mènent à chaque jour. */
export function Ouverture() {
  return (
    <section className={styles.scene} aria-labelledby="titre-programme">
      <h1 id="titre-programme" className={styles.titre}>
        Programme
      </h1>
      <div className={styles.quand}>
        <p>
          <span>Cinq jours à {evenement.ville}, </span>
          <span>du mercredi au dimanche, </span>
          <span>{evenement.periode.toLowerCase()}</span>
        </p>
        <Etiquette couleur="lilas">{`Horaires : ${horaires.valeur ?? horaires.libelle}`}</Etiquette>
      </div>

      <nav className={styles.semaine} aria-label="Les cinq jours">
        <Antilope className={styles.antilope} />
        <Ruban dessin={rubans.mobile} className={`${styles.ruban} ${styles.mobile}`} />
        <Ruban dessin={rubans.tablette} className={`${styles.ruban} ${styles.tablette}`} />
        <Ruban dessin={rubans.bureau} className={`${styles.ruban} ${styles.bureau}`} />
        <ol role="list">
          {programme.map(({ code, jour, enBref }) => (
            <li key={code}>
              <a href={`#${code}`} className={styles.arret}>
                <span className={styles.nom}>{jour} </span>
                <span className={styles.enBref}>{enBref}</span>
                <span className={styles.pastille} aria-hidden="true">
                  <svg viewBox="0 0 18 18">
                    <path d="M9 3v12M4 10l5 5 5-5" />
                  </svg>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Appel className={styles.actions} />
    </section>
  );
}
