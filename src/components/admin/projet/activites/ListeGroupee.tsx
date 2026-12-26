import { Titre } from "@/components/ui/Titre";

import { ListeActivites } from "../socle/CarteActivite";
import { accorder } from "../socle/formats";
import { actionStatut } from "./actionStatut";
import type { EcranActivites } from "./donnees";
import styles from "./ListeGroupee.module.css";
import type { GroupeDePage, Groupement } from "./regroupement";

interface PropsListeGroupee {
  groupes: readonly GroupeDePage[];
  groupement: Groupement;
  profil: EcranActivites["profil"];
  jour: string;
  retour: string;
}

export function ListeGroupee({ groupes, groupement, profil, jour, retour }: PropsListeGroupee) {
  return (
    <div className={styles.groupes}>
      {groupes.map(({ cle, titre, total, suite, activites }) => (
        <section key={cle} aria-labelledby={`groupe-${cle}`} className={styles.groupe}>
          <div className={styles.tete}>
            <Titre niveau={2} taille="s" id={`groupe-${cle}`}>
              {titre}
              {suite ? " (suite)" : null}
            </Titre>
            <p>{accorder(total, "activité")}</p>
          </div>
          <ListeActivites
            activites={activites}
            jour={jour}
            legende={titre}
            masquerCommission={groupement === "commission"}
            actions={actionStatut(profil, retour)}
          />
        </section>
      ))}
    </div>
  );
}
