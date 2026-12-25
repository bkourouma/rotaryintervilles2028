import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

import styles from "./Tableau.module.css";
import { typographier } from "./Texte.typo";

export interface ColonneTableau {
  cle: string;
  titre: string;
  /** Aligne à droite sur grand écran (montants, effectifs). */
  nombre?: boolean;
}

export interface LigneTableau {
  cle: string;
  cellules: Readonly<Record<string, ReactNode>>;
}

export interface PropsTableau extends Omit<ComponentPropsWithRef<"table">, "children"> {
  legende: ReactNode;
  legendeMasquee?: boolean;
  /** La première colonne sert d’en-tête de ligne. */
  colonnes: readonly ColonneTableau[];
  lignes: readonly LigneTableau[];
  libelleVide?: string;
}

/* Les rôles sont explicites : l’affichage en fiches ferait sinon perdre la sémantique. */
export function Tableau({
  legende,
  legendeMasquee = false,
  colonnes,
  lignes,
  libelleVide = "Aucun élément à afficher.",
  className,
  ...reste
}: PropsTableau) {
  const idLegende = useId();

  return (
    <div className={[styles.cadre, className ?? ""].filter(Boolean).join(" ")}>
      <table {...reste} className={styles.tableau} role="table" aria-labelledby={idLegende}>
        <caption id={idLegende} className={legendeMasquee ? "lecteur-seul" : styles.legende}>
          {typographier(legende)}
        </caption>
        <thead className={styles.tete} role="rowgroup">
          <tr role="row">
            {colonnes.map((colonne) => (
              <th
                key={colonne.cle}
                role="columnheader"
                scope="col"
                className={colonne.nombre ? styles.nombre : undefined}
              >
                {typographier(colonne.titre)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {lignes.length === 0 ? (
            <tr role="row">
              <td role="cell" colSpan={colonnes.length}>
                {typographier(libelleVide)}
              </td>
            </tr>
          ) : null}
          {lignes.map((ligne) => (
            <tr key={ligne.cle} role="row">
              {colonnes.map((colonne, rang) => {
                const contenu = typographier(ligne.cellules[colonne.cle]);
                const classe = colonne.nombre ? styles.nombre : undefined;
                return rang === 0 ? (
                  <th
                    key={colonne.cle}
                    role="rowheader"
                    scope="row"
                    className={[styles.entete, classe].filter(Boolean).join(" ")}
                  >
                    {contenu}
                  </th>
                ) : (
                  <td key={colonne.cle} role="cell" className={classe}>
                    <span className={styles.rubrique} aria-hidden="true">
                      {typographier(colonne.titre)}
                    </span>
                    <span className={styles.valeur}>{contenu}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
