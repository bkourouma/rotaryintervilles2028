import type { ReactNode } from "react";

import { RocheElephant, Singe } from "@/components/site/Illustrations";
import { Lobe } from "@/components/ui/Lobe";
import { Rivage } from "@/components/ui/Rivage";
import type { NomForme } from "@/components/ui/Rivage.formes";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { localites, patrimoine, type CodeLocalite } from "@/content/patrimoine";

import { CapsuleIle } from "./CapsuleIle";
import { Amulettes, Danseurs, Panthere, RocherSanctuaire, Sandales, Ville } from "./Dessins";
import styles from "./Patrimoine.module.css";

interface Ile {
  forme: NomForme;
  /** Un dessin par lieu, dans l’ordre de `patrimoine`. */
  dessins: ReactNode[];
}

const iles: Record<CodeLocalite, Ile> = {
  gbetitapea: { forme: "ileA", dessins: [<Singe key="singe" />] },
  vavoua: { forme: "ileB", dessins: [<Amulettes key="amulettes" />] },
  daloa: { forme: "ileB", dessins: [<Sandales key="sandales" />, <Ville key="ville" />] },
  brizeboua: { forme: "ileA", dessins: [<RocheElephant key="roche" />] },
  issia: {
    forme: "ileB",
    dessins: [<RocherSanctuaire key="rocher" />, <Danseurs key="danseurs" />],
  },
  zoukougbeu: { forme: "ileA", dessins: [<Panthere key="panthere" />] },
};

/** Le plan à explorer : une île par localité ; la capsule choisie l’allume en jaune. */
export function Patrimoine() {
  return (
    <Lobe couleur="eau" rive="A" className={styles.patrimoine} aria-labelledby="titre-patrimoine">
      <div className={styles.tete}>
        <Titre niveau={2} id="titre-patrimoine" className={styles.titre}>
          Le <span className={styles.insecable}>Haut-Sassandra</span>, île par île
        </Titre>
        <Texte taille="l">
          Un plan pour choisir, pas pour se repérer : les îles sont dessinées sans échelle et leur
          place n’indique ni distance ni direction.
        </Texte>
      </div>

      <nav aria-label="Localités du plan" className={styles.legende}>
        <ul role="list">
          {localites.map(({ code, nom }) => (
            <li key={code}>
              <CapsuleIle code={code}>{nom}</CapsuleIle>
            </li>
          ))}
        </ul>
      </nav>

      <ul role="list" className={styles.archipel}>
        {localites.map(({ code }) => {
          const { forme, dessins } = iles[code];
          const lieux = patrimoine.filter((site) => site.localite === code);
          return (
            <li key={code} id={code} className={`${styles.ile} ${styles[code]}`}>
              <Rivage forme={forme} etire className={styles.terre} />
              {lieux.map(({ nom, description }, rang) => (
                <div key={nom} className={styles.lieu}>
                  <div className={styles.dessin}>{dessins[rang]}</div>
                  <Titre niveau={3} taille="m">
                    {nom}
                  </Titre>
                  <Texte taille="l">{description}</Texte>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </Lobe>
  );
}
