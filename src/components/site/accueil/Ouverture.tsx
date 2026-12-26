import Image from "next/image";

import { Capsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Rivage } from "@/components/ui/Rivage";
import { typographier } from "@/components/ui/Texte.typo";
import { evenement } from "@/content/evenement";
import { hotelOfficiel } from "@/content/hebergement";
import { sites } from "@/content/programme";

import { Antilope } from "../Illustrations";
import { Appel } from "./Appel";
import styles from "./Ouverture.module.css";

const lieu = (nom: string) => sites.find((site) => site.nom === nom)?.nom ?? nom;

// Lignes du titre ; « Intervilles » passe à la ligne sur téléphone et tablette.
const lignes = evenement.nom
  .split(/ (?=des |de )/)
  .map((ligne) => ligne.split(/ (?=Intervilles)/));

export function Ouverture() {
  return (
    <section className={styles.scene} aria-labelledby="titre-accueil">
      <Rivage forme="daloaMobile" etire className={`${styles.plan} ${styles.planMobile}`} />
      <Rivage forme="daloaTablette" etire className={`${styles.plan} ${styles.planTablette}`} />
      <Rivage forme="daloaBureau" etire className={`${styles.plan} ${styles.planBureau}`} />
      <Antilope className={styles.antilope} />
      {/* L’emblème officiel sur son île blanche : en haut à droite, puis à gauche du titre sur ordinateur. */}
      <Lobe as="div" forme="ile" rive="B" couleur="blanc" className={styles.embleme}>
        <Image
          src="/brand/embleme-45e.webp"
          alt={"Emblème de la 45e\u00A0Réunion Intervilles\u00A0: une antilope, une cabosse et la carte de la Côte d’Ivoire"}
          width={892}
          height={551}
          sizes="(min-width: 64rem) 24vw, (min-width: 37.5rem) 27vw, 33vw"
          loading="eager"
        />
      </Lobe>

      <h1 id="titre-accueil" className={styles.titre} aria-label={evenement.nom}>
        {lignes.map(([debut, suite]) => (
          <span key={debut} className={styles.ligne}>
            {typographier(debut)}{" "}
            {suite ? <span className={`${styles.ligne} ${styles.ligneCourte}`}>{suite}</span> : null}
          </span>
        ))}
      </h1>
      <p className={styles.quand}>
        <span>
          {evenement.ville} · {evenement.periode}
        </span>
        <span>du mercredi au dimanche</span>
      </p>
      <p className={styles.signature}>
        <span>L’or brun, </span>
        <span>au cœur de la </span>
        <span>cité des antilopes</span>
      </p>

      <ul role="list" className={styles.lieux} aria-label="Lieux des Intervilles">
        <li className={styles.hotel}>
          <Capsule href="/hebergement" icone="repere" className={styles.lieu}>
            {hotelOfficiel.nom}
          </Capsule>
        </li>
        <li className={styles.plage}>
          <Capsule href="#samedi" icone="repere" className={styles.lieu}>
            {lieu("Bogats Beach")}
          </Capsule>
        </li>
        <li className={styles.village}>
          <Capsule href="/programme" icone="repere" className={styles.lieu}>
            {lieu("Village des Intervilles")}
          </Capsule>
        </li>
      </ul>

      <Appel className={styles.actions} />
    </section>
  );
}
