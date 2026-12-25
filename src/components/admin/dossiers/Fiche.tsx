import type { ReactNode } from "react";

import { Titre } from "@/components/ui/Titre";

import { LienTelephone } from "../Valeurs";
import styles from "./Fiche.module.css";

/** Section titrée d'une fiche d'inscription. */
export function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <Titre niveau={2} taille="s">
        {titre}
      </Titre>
      {children}
    </section>
  );
}

export interface Fait {
  terme: string;
  fait: ReactNode;
  /** Prend toute la largeur (adresse, texte libre). */
  large?: boolean;
}

/** Au-delà de 13 chiffres, un numéro ne tient plus dans une demi-largeur de téléphone. */
export const faitTelephone = (numero: string): Fait => ({
  terme: "Téléphone",
  fait: <LienTelephone numero={numero} />,
  large: numero.length > 14,
});

/** Termes et valeurs, version serrée de l'outil. */
export function Faits({ faits }: { faits: readonly Fait[] }) {
  return (
    <dl className={styles.faits}>
      {faits.map(({ terme, fait, large }) => (
        <div key={terme} className={large ? styles.large : undefined}>
          <dt>{terme}</dt>
          <dd>{fait}</dd>
        </div>
      ))}
    </dl>
  );
}

/** En-tête de fiche : référence, montant total, statut. */
export function Resume({ children }: { children: ReactNode }) {
  return <div className={styles.resume}>{children}</div>;
}
