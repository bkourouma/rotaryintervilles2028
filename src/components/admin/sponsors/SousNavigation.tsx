// Rubriques des sponsors, pour un compte habilité. Les réglages : administrateur seulement.
import { Capsule } from "@/components/ui/Capsule";

import {
  CHEMIN_A_FAIRE,
  CHEMIN_DEMANDES,
  CHEMIN_ENTREPRISES,
  CHEMIN_REGLAGES_SPONSORS,
  CHEMIN_SPONSORS,
} from "./chemins";
import styles from "./SousNavigation.module.css";

export type RubriqueSponsors = "bord" | "entreprises" | "a-faire" | "demandes" | "reglages";

const RUBRIQUES: readonly { cle: RubriqueSponsors; libelle: string; href: string }[] = [
  { cle: "bord", libelle: "Vue d’ensemble", href: CHEMIN_SPONSORS },
  { cle: "entreprises", libelle: "Entreprises", href: CHEMIN_ENTREPRISES },
  { cle: "a-faire", libelle: "À faire", href: CHEMIN_A_FAIRE },
  { cle: "demandes", libelle: "Demandes", href: CHEMIN_DEMANDES },
  { cle: "reglages", libelle: "Réglages", href: CHEMIN_REGLAGES_SPONSORS },
];

export function SousNavigationSponsors({
  courant,
  administrateur,
}: {
  courant: RubriqueSponsors;
  administrateur: boolean;
}) {
  return (
    <nav aria-label="Rubriques des sponsors">
      <ul role="list" className={styles.liste}>
        {RUBRIQUES.filter(({ cle }) => cle !== "reglages" || administrateur).map(
          ({ cle, libelle, href }) => (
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
          ),
        )}
      </ul>
    </nav>
  );
}
