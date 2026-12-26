// Rubriques des rapports financiers, visibles de tout compte actif.
import { Capsule } from "@/components/ui/Capsule";

import styles from "./SousNavigation.module.css";

export type RubriqueRapports = "compte-rendu" | "commissions" | "arretes";

const RUBRIQUES: readonly { cle: RubriqueRapports; libelle: string; href: string }[] = [
  { cle: "compte-rendu", libelle: "Compte rendu", href: "/admin/finances/rapports" },
  { cle: "commissions", libelle: "Commissions", href: "/admin/finances/rapports/commissions" },
  { cle: "arretes", libelle: "Arrêtés", href: "/admin/finances/rapports/arretes" },
];

export function SousNavigationRapports({ courant }: { courant: RubriqueRapports }) {
  return (
    <nav aria-label="Rapports financiers">
      <ul role="list" className={styles.liste}>
        {RUBRIQUES.map(({ cle, libelle, href }) => (
          <li key={cle}>
            <Capsule
              href={href}
              couleur={cle === courant ? "jaune" : "lilas"}
              taille="s"
              icone="point"
              actif={cle === courant}
              aria-current={cle === courant ? "page" : undefined}
            >
              {libelle}
            </Capsule>
          </li>
        ))}
      </ul>
    </nav>
  );
}
