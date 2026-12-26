import type { CSSProperties, ReactNode } from "react";

import { espacer } from "@/components/ui/Texte.typo";
import type { SponsorPublic } from "@/server/sponsors/public";

import { COLONNES, type Disposition } from "./disposition";
import styles from "./Logos.module.css";

const TAILLES_IMAGE: Record<Disposition, string> = {
  rare: "(min-width: 64rem) 30vw, (min-width: 48rem) 45vw, 92vw",
  moyenne: "(min-width: 64rem) 24vw, (min-width: 48rem) 32vw, 45vw",
  ample: "(min-width: 64rem) 20vw, (min-width: 48rem) 25vw, 45vw",
  compacte: "(min-width: 64rem) 16vw, (min-width: 48rem) 22vw, 45vw",
};

/**
 * Les logos de sponsors, chacun entier sur sa plaque blanche : ni rogné, ni recoloré, ni
 * déformé. `<img>` et non `next/image` : l’optimiseur garderait le logo d’un sponsor retiré.
 */
export function Logos({
  sponsors,
  ampleur,
  aDroite = false,
  entete,
  nommePar,
}: {
  sponsors: SponsorPublic[];
  ampleur: Disposition;
  aDroite?: boolean;
  /** Écrit en tête de la première vignette : l’intitulé du groupe, sur l’accueil. */
  entete?: ReactNode;
  /** Identifiant de l’intitulé qui nomme la liste. */
  nommePar?: string;
}) {
  const { telephone, tablette, ordinateur } = COLONNES[ampleur];
  const colonnes = {
    "--telephone": telephone,
    "--tablette": tablette,
    "--ordinateur": ordinateur,
  } as CSSProperties;
  const classes = [styles.logos, styles[ampleur]];
  if (aDroite) classes.push(styles.aDroite);

  return (
    <ul
      role="list"
      className={classes.join(" ")}
      style={colonnes}
      aria-labelledby={nommePar}
    >
      {sponsors.map(({ nom, logo, siteWeb, logoTresClair }, rang) => {
        const plaque = (
          <span
            className={
              logoTresClair === true ? `${styles.plaque} ${styles.plaqueSombre}` : styles.plaque
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo.src}
              srcSet={logo.srcSet}
              sizes={TAILLES_IMAGE[ampleur]}
              width={logo.largeur}
              height={logo.hauteur}
              loading="lazy"
              decoding="async"
              alt={nom}
              className={styles.logo}
            />
          </span>
        );
        // Deux sponsors peuvent porter le même nom affiché : l’adresse du logo les distingue.
        return (
          <li key={logo.src} className={styles[`galet${rang % 3}`]}>
            {rang === 0 ? entete : null}
            {plaque}
            {siteWeb ? (
              <a href={siteWeb} rel="noopener noreferrer" className={styles.lien}>
                <span>{nom}</span>
                <span className="lecteur-seul">{espacer(" : voir son site")}</span>
              </a>
            ) : (
              <span className={styles.nom}>{nom}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
