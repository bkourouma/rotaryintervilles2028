import type { ReactNode } from "react";

import { type ColonneTableau, type LigneTableau, Tableau } from "@/components/ui/Tableau";

import styles from "./ListeDense.module.css";
import { Pagination, type PropsPagination } from "./Pagination";

/** Détail secondaire : lu partout, masqué à l’écran sur la fiche du téléphone. */
export function HorsFiche({ children }: { children: ReactNode }) {
  return <span className={styles.horsFiche}>{children}</span>;
}

/** Texte coupé à deux lignes à l’écran ; il reste entier pour les lecteurs d’écran. */
export function DeuxLignes({ children }: { children: ReactNode }) {
  return <span className={styles.deuxLignes}>{children}</span>;
}

interface PropsListeDense {
  /** Décrit la liste aux lecteurs d’écran ; le titre de la page suffit à l’écran. */
  legende: string;
  /**
   * Cinq, dans cet ordre (la fiche du téléphone les place par leur rang) : référence et date,
   * nom, participants ou contact, montant, statut. La première porte le lien vers la fiche.
   */
  colonnes: readonly ColonneTableau[];
  lignes: readonly LigneTableau[];
  /** Rendu à la place du tableau quand il n’y a aucune ligne : un `EtatVide`. */
  vide: ReactNode;
  pagination?: PropsPagination;
  /** La marque de statut passe à la ligne au lieu d’élargir la page. */
  statutSouple?: boolean;
}

/** Tableau du site en version serrée : une fiche courte et cliquable par ligne sur téléphone. */
export function ListeDense({ legende, colonnes, lignes, vide, pagination, statutSouple }: PropsListeDense) {
  if (lignes.length === 0) return vide;
  return (
    <>
      <Tableau
        legende={legende}
        legendeMasquee
        colonnes={colonnes}
        lignes={lignes}
        className={statutSouple ? `${styles.liste} ${styles.statutSouple}` : styles.liste}
      />
      {pagination ? <Pagination {...pagination} /> : null}
    </>
  );
}
