import type { ReactNode } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";

import styles from "./EnTetePage.module.css";

interface PropsEnTetePage {
  /** Le seul `<h1>` de la page. */
  titre: ReactNode;
  /** Une phrase ou un compte, sous le titre. */
  description?: ReactNode;
  /** Page parente, pour une fiche. */
  parent?: { href: string; libelle: string };
  /** Statut ou commande, à droite du titre sur grand écran. */
  children?: ReactNode;
}

export function EnTetePage({ titre, description, parent, children }: PropsEnTetePage) {
  return (
    <header className={styles.entete}>
      {parent ? (
        <Capsule
          href={parent.href}
          couleur="lilas"
          taille="s"
          icone="retour"
          className={styles.parent}
        >
          {parent.libelle}
        </Capsule>
      ) : null}
      <div className={styles.titres}>
        <Titre niveau={1}>{titre}</Titre>
        {description ? <Texte>{description}</Texte> : null}
      </div>
      {children ? <div className={styles.complement}>{children}</div> : null}
    </header>
  );
}
