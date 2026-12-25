import type { ReactNode } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";

import styles from "./BarreListe.module.css";
import { CHEMINS, lienListe } from "./filtres";
import type { Rubrique, Termes } from "./memoire";

type Action = (formulaire: FormData) => Promise<void>;

function Caches({ valeurs }: { valeurs: Record<string, string> }) {
  return Object.entries(valeurs).map(([nom, valeur]) => (
    <input key={nom} type="hidden" name={nom} value={valeur} />
  ));
}

/** Bouton « Effacer la recherche » : les filtres restent. */
export function EffacerRecherche({
  action,
  conserves,
}: {
  action: Action;
  conserves: Record<string, string>;
}) {
  return (
    <form action={action}>
      <Caches valeurs={conserves} />
      <Capsule type="submit" couleur="lilas" icone="croix">
        Effacer la recherche
      </Capsule>
    </form>
  );
}

interface PropsBarreListe {
  rubrique: Rubrique;
  termes: Termes;
  conserves: Record<string, string>;
  rechercher: Action;
  effacer: Action;
  /** Les listes déroulantes du formulaire de filtres. */
  children: ReactNode;
}

/** Recherche (envoyée en POST) puis filtres (dans l'adresse). Tout marche sans JavaScript. */
export function BarreListe({
  rubrique,
  termes,
  conserves,
  rechercher,
  effacer,
  children,
}: PropsBarreListe) {
  const actifs = Object.keys(conserves).length;
  const cherche = Boolean(termes.recherche || termes.club);

  return (
    <div className={styles.barre}>
      <search>
        {/* La clé remet les champs à jour quand la mémoire change. */}
        <form
          key={`${termes.recherche}\n${termes.club}`}
          action={rechercher}
          className={styles.recherche}
        >
          <Caches valeurs={conserves} />
          <Champ
            label="Nom, référence, e-mail ou téléphone"
            name="recherche"
            type="search"
            maxLength={100}
            autoComplete="off"
            enterKeyHint="search"
            defaultValue={termes.recherche}
          />
          {/* Sur téléphone, ce champ se montre avec le volet des filtres. */}
          <div className={styles.champClub}>
            <Champ
              label="Club"
              name="club"
              type="search"
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              defaultValue={termes.club}
            />
          </div>
          <Capsule type="submit" className={styles.envoyer}>
            Rechercher
          </Capsule>
        </form>
      </search>

      {cherche ? (
        <div className={styles.enCours}>
          <p>
            {"Recherche en cours\u00A0: "}
            {termes.recherche ? `«\u00A0${termes.recherche}\u00A0»` : null}
            {termes.recherche && termes.club ? ", " : null}
            {termes.club ? `club «\u00A0${termes.club}\u00A0»` : null}
          </p>
          <EffacerRecherche action={effacer} conserves={conserves} />
        </div>
      ) : null}

      <details className={styles.filtres}>
        <summary>
          <span className={styles.etroit}>Club, filtres et tri</span>
          <span className={styles.large}>Filtres et tri</span>
          {actifs > 0 ? ` (${actifs}\u00A0${actifs > 1 ? "actifs" : "actif"})` : ""}
        </summary>
        <form
          key={JSON.stringify(conserves)}
          action={CHEMINS[rubrique]}
          method="get"
          className={styles.grille}
        >
          {children}
          <div className={styles.commandes}>
            <Capsule type="submit">Appliquer</Capsule>
            {actifs > 0 ? (
              <Capsule href={lienListe(rubrique, {})} couleur="lilas" icone="croix">
                Retirer les filtres
              </Capsule>
            ) : null}
          </div>
        </form>
      </details>
    </div>
  );
}
