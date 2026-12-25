import type { ComponentPropsWithRef } from "react";

import styles from "./Etapes.module.css";
import { typographier } from "./Texte.typo";

export interface PropsEtapes extends Omit<ComponentPropsWithRef<"nav">, "children"> {
  etapes: readonly string[];
  /** Rang de l’étape en cours, à partir de 1. */
  courante: number;
  libelleNavigation?: string;
  libelleRang?: (rang: number, total: number) => string;
  libelleTerminee?: string;
  libelleAVenir?: string;
}

const rangParDefaut = (rang: number, total: number) => `Étape ${rang} sur ${total}`;

export function Etapes({
  etapes,
  courante,
  libelleNavigation = "Étapes de l’inscription",
  libelleRang = rangParDefaut,
  libelleTerminee = "terminée",
  libelleAVenir = "à venir",
  className,
  ...reste
}: PropsEtapes) {
  const total = etapes.length;
  const rangCourant = Math.min(Math.max(courante, 1), total);

  return (
    <nav
      aria-label={libelleNavigation}
      {...reste}
      className={[styles.etapes, className ?? ""].filter(Boolean).join(" ")}
    >
      <p className={styles.resume}>
        {typographier(libelleRang(rangCourant, total))}
        <span className={styles.nom}>
          <span className="lecteur-seul">{"\u00A0: "}</span>
          {typographier(etapes[rangCourant - 1])}
        </span>
      </p>
      <ol
        role="list"
        className={styles.liste}
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {etapes.map((etape, index) => {
          const rang = index + 1;
          const etat = rang < rangCourant ? "faite" : rang > rangCourant ? "aVenir" : "courante";
          return (
            <li
              key={etape}
              className={`${styles.etape} ${styles[etat]}`}
              aria-current={etat === "courante" ? "step" : undefined}
            >
              <span className={styles.repere} aria-hidden="true">
                {etat === "faite" ? (
                  <svg viewBox="0 0 18 18">
                    <path d="M3.5 9.5l4 4 7-9" />
                  </svg>
                ) : (
                  rang
                )}
              </span>
              <span className={styles.titre}>
                {typographier(etape)}
                {etat === "courante" ? null : (
                  <span className="lecteur-seul">
                    , {etat === "faite" ? libelleTerminee : libelleAVenir}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
