import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { estClos, type StatutActivite } from "@/server/projet/constantes";

import { construireLien } from "../../url";
import { ListeActivites } from "../socle/CarteActivite";
import { accorder } from "../socle/formats";
import { actionStatut } from "./actionStatut";
import { voirStatutEnListe } from "./actions";
import type { Colonne } from "./colonnes";
import type { EcranActivites } from "./donnees";
import { Glisser } from "./Glisser";
import styles from "./Tableau.module.css";
import { CHEMINS_VUE } from "./vues";

interface PropsTableau {
  colonnes: readonly Colonne[];
  /** Colonne montrée sur téléphone et tablette. */
  ouverte: StatutActivite;
  profil: EcranActivites["profil"];
  jour: string;
  retour: string;
}

/**
 * Colonnes par statut. Jusqu’à 64rem, une seule à la fois, choisie par des liens ; au-delà,
 * toutes. Le statut se change par le contrôle de chaque carte ; glisser n’est qu’un plus.
 */
export function Tableau({ colonnes, ouverte, profil, jour, retour }: PropsTableau) {
  return (
    <>
      <nav aria-label="Colonnes du tableau" className={styles.choix}>
        <ul role="list">
          {colonnes.map(({ statut, libelle, total }) => (
            <li key={statut}>
              <Capsule
                href={construireLien(CHEMINS_VUE.tableau, { colonne: statut })}
                prefetch={false}
                scroll={false}
                couleur={statut === ouverte ? "jaune" : "lilas"}
                taille="s"
                icone="point"
                actif={statut === ouverte}
                aria-current={statut === ouverte ? "true" : undefined}
                className={styles.lien}
              >
                {libelle} {total}
                <span className="lecteur-seul"> {total < 2 ? "activité" : "activités"}</span>
              </Capsule>
            </li>
          ))}
        </ul>
      </nav>
      <p className={styles.plusBas}>
        Plus bas&nbsp;:
        {colonnes
          .filter(({ statut }) => estClos(statut))
          .map(({ statut, libelle, total }) => (
            <a key={statut} href={`#colonne-${statut}`}>
              {libelle} {total}
            </a>
          ))}
      </p>
      <Glisser className={styles.colonnes}>
        {colonnes.map(({ statut, libelle, total, activites }) => (
          <section
            key={statut}
            aria-labelledby={`colonne-${statut}`}
            className={styles.colonne}
            data-colonne={statut}
            data-ouverte={statut === ouverte || undefined}
          >
            <div className={styles.tete}>
              <Titre niveau={2} taille="s" id={`colonne-${statut}`}>
                {libelle}
              </Titre>
              <p>
                {total}
                <span className="lecteur-seul"> {total < 2 ? "activité" : "activités"}</span>
              </p>
            </div>
            {total === 0 ? <p>Rien dans cette colonne.</p> : null}
            <ListeActivites
              activites={activites}
              jour={jour}
              legende={libelle}
              compacte
              actions={actionStatut(profil, retour)}
            />
            {total > activites.length ? (
              <form action={voirStatutEnListe} className={styles.suite}>
                <input type="hidden" name="statut" value={statut} />
                <p>
                  {accorder(activites.length, "activité affichée", "activités affichées")} sur{" "}
                  {total}.
                </p>
                <Capsule type="submit" couleur="lilas" taille="s" icone="point">
                  Tout voir en liste
                </Capsule>
              </form>
            ) : null}
          </section>
        ))}
      </Glisser>
    </>
  );
}
