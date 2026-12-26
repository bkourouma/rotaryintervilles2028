// Tableau de montants par groupes : une fiche par ligne sur téléphone, un vrai tableau au large
// et sur le papier. Les rôles sont explicites : l’affichage en fiches ferait sinon perdre la
// sémantique (comme `components/ui/Tableau`).
import Link from "next/link";

import { Marque } from "@/components/admin/Statut";
import { Montant } from "@/components/admin/Valeurs";

import type { Cellule, GroupeMontants, LigneMontants } from "./presentation";
import styles from "./TableauMontants.module.css";

interface PropsTableauMontants {
  /** Identifiant du titre qui nomme le tableau. */
  titreId: string;
  /** Titre de la première colonne, puis un par cellule. */
  colonnes: readonly [string, ...string[]];
  groupes: readonly GroupeMontants[];
  total?: LigneMontants;
}

function Valeur({ cellule }: { cellule: Cellule }) {
  if (cellule === null) {
    return (
      <>
        <span aria-hidden="true">–</span>
        <span className="lecteur-seul">Sans objet</span>
      </>
    );
  }
  return "texte" in cellule ? cellule.texte : <Montant valeur={cellule.montantFcfa} />;
}

function Rangee({
  ligne: { libelle, href, complement, detail, alerte, cellules },
  rubriques,
  genre,
}: {
  ligne: LigneMontants;
  rubriques: readonly string[];
  genre: "groupe" | "ligne" | "total";
}) {
  const rangee = (
    <tr role="row" className={styles[genre]}>
      <th role="rowheader" scope="row">
        <span className={styles.libelle}>
          {href ? (
            <Link href={href} className={styles.lien}>
              {libelle}
            </Link>
          ) : (
            libelle
          )}
          {alerte ? (
            <Marque ton="corail" signe="attention">
              {alerte}
            </Marque>
          ) : null}
        </span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </th>
      {cellules.map((cellule, rang) => (
        <td key={rubriques[rang]} role="cell" data-vide={cellule === null || undefined}>
          <span className={styles.rubrique} aria-hidden="true">
            {rubriques[rang]}
          </span>
          <span>
            <Valeur cellule={cellule} />
          </span>
        </td>
      ))}
    </tr>
  );
  if (!complement) return rangee;
  return (
    <>
      {rangee}
      <tr role="row" className={styles.complement}>
        <td role="cell" colSpan={rubriques.length + 1}>
          {complement}
        </td>
      </tr>
    </>
  );
}

export function TableauMontants({ titreId, colonnes, groupes, total }: PropsTableauMontants) {
  const [premiere, ...rubriques] = colonnes;
  return (
    <div className={styles.cadre}>
      <table role="table" aria-labelledby={titreId} className={styles.tableau}>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              {premiere}
            </th>
            {rubriques.map((rubrique) => (
              <th key={rubrique} role="columnheader" scope="col">
                {rubrique}
              </th>
            ))}
          </tr>
        </thead>
        {groupes.map((groupe) => (
          <tbody key={groupe.cle} role="rowgroup">
            <Rangee ligne={groupe} rubriques={rubriques} genre="groupe" />
            {groupe.lignes.map((ligne) => (
              <Rangee key={ligne.cle} ligne={ligne} rubriques={rubriques} genre="ligne" />
            ))}
          </tbody>
        ))}
        {/* Pas de `tfoot` : il serait répété au bas de chaque page imprimée. */}
        {total ? (
          <tbody role="rowgroup">
            <Rangee ligne={total} rubriques={rubriques} genre="total" />
          </tbody>
        ) : null}
      </table>
    </div>
  );
}
