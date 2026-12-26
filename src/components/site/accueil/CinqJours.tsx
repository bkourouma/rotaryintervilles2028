import type { CSSProperties } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Rivage, type CouleurAplat } from "@/components/ui/Rivage";
import type { NomForme } from "@/components/ui/Rivage.formes";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { horaires, programme, type CodeJour } from "@/content/programme";

import styles from "./CinqJours.module.css";

interface Presquile {
  couleur: CouleurAplat;
  formes: readonly [NomForme, NomForme];
  /** Largeur de la presqu’île sur grand écran. */
  part: string;
}

const presquiles: Record<CodeJour, Presquile> = {
  mercredi: {
    couleur: "jaune",
    formes: ["presquileA", "presquileLongueA"],
    part: "50%",
  },
  jeudi: {
    couleur: "terre",
    formes: ["presquileB", "presquileLongueB"],
    part: "44%",
  },
  vendredi: {
    couleur: "lilas",
    formes: ["presquileA", "presquileLongueB"],
    part: "58%",
  },
  samedi: {
    couleur: "corail",
    formes: ["presquileB", "presquileLongueA"],
    part: "52%",
  },
  dimanche: {
    couleur: "bleu",
    formes: ["presquileA", "presquileLongueA"],
    part: "53%",
  },
};

export function CinqJours() {
  return (
    <section id="jours" className={styles.jours} aria-labelledby="titre-jours">
      <Titre niveau={2} id="titre-jours" className={styles.titre}>
        Cinq jours à Daloa
      </Titre>
      <ol role="list" className={styles.semaine}>
        {programme.map(({ code, jour, resume }, rang) => {
          const { couleur, formes, part } = presquiles[code];
          const droite = rang % 2 === 1;
          return (
            <li
              key={code}
              id={code}
              className={`${styles.jour} ${droite ? styles.droite : ""}`}
              style={{ "--part": part } as CSSProperties}
            >
              <Rivage
                forme={formes[0]}
                couleur={couleur}
                miroir={droite}
                etire
                className={`${styles.lobe} ${styles.court}`}
              />
              <Rivage
                forme={formes[1]}
                couleur={couleur}
                miroir={droite}
                etire
                className={`${styles.lobe} ${styles.long}`}
              />
              <Titre niveau={3} className={styles.nom}>
                {jour}
              </Titre>
              <Texte taille="l" className={styles.resume}>
                {resume}
              </Texte>
            </li>
          );
        })}
      </ol>
      <div className={styles.suite}>
        <Capsule href="/programme">Voir le programme</Capsule>
        <Texte taille="s">Horaires&nbsp;: {horaires.valeur ?? horaires.libelle}</Texte>
      </div>
    </section>
  );
}
