"use client";

import type { ReactNode } from "react";

import { Etiquette } from "@/components/ui/Etiquette";
import { typographier } from "@/components/ui/Texte.typo";

import styles from "./Fiche.module.css";

export const idFiche = (cle: string) => `fiche-${cle}`;

export type EtatFiche = "complete" | "aCompleter" | "aCorriger";

export interface PropsFiche {
  cle: string;
  numero: number;
  nom: string;
  detail?: ReactNode;
  etat: EtatFiche;
  ouverte: boolean;
  surBascule: () => void;
  children: ReactNode;
}

/** Une personne du groupe, repliée en une ligne. Seule la fiche ouverte montre ses champs. */
export function Fiche({
  cle,
  numero,
  nom,
  detail,
  etat,
  ouverte,
  surBascule,
  children,
}: PropsFiche) {
  const corps = `${idFiche(cle)}-corps`;
  return (
    <li className={`${styles.fiche} ${ouverte ? styles.ouverte : ""}`}>
      <h3 className={styles.titre}>
        <button
          type="button"
          id={idFiche(cle)}
          className={styles.bascule}
          aria-expanded={ouverte}
          aria-controls={ouverte ? corps : undefined}
          onClick={surBascule}
        >
          <span className={styles.numero}>
            <span className="lecteur-seul">Personne </span>
            {numero}
          </span>
          <span className={styles.texte}>
            <span className={styles.nom}>{nom}</span>
            {detail ? <span className={styles.detail}>{typographier(detail)}</span> : null}
            {etat === "complete" ? (
              <span className="lecteur-seul">, complet</span>
            ) : (
              <Etiquette
                couleur={etat === "aCorriger" ? "corail" : "jaune"}
                className={styles.etat}
              >
                {etat === "aCorriger" ? "À corriger" : "À compléter"}
              </Etiquette>
            )}
          </span>
          <svg className={styles.chevron} viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 7l5 5 5-5" />
          </svg>
        </button>
      </h3>
      {ouverte ? (
        <div id={corps} className={styles.corps}>
          {children}
        </div>
      ) : null}
    </li>
  );
}

export function Fiches({ children }: { children: ReactNode }) {
  return (
    <ul role="list" className={styles.fiches}>
      {children}
    </ul>
  );
}
