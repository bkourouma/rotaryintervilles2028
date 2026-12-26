import barre from "@/components/admin/recherche/BarreListe.module.css";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import {
  ListeDeroulante,
  type OptionListe,
} from "@/components/ui/ListeDeroulante";
import {
  LIBELLES_VISIBILITE_DOCUMENT,
  VISIBILITES_DOCUMENT,
} from "@/server/documents/constantes";
import {
  LIBELLES_TRI_DOCUMENT,
  TRIS_DOCUMENT,
} from "@/server/documents/validation/lectures";

import {
  effacerRechercheBibliotheque,
  rechercherBibliotheque,
} from "./actions";
import styles from "./Bibliotheque.module.css";
import { CHEMIN_BIBLIOTHEQUE, lienBibliotheque, OPTIONS_TYPE } from "./filtres";

function Caches({ valeurs }: { valeurs: Record<string, string> }) {
  return Object.entries(valeurs).map(([nom, valeur]) => (
    <input key={nom} type="hidden" name={nom} value={valeur} />
  ));
}

export function EffacerRechercheDocuments({
  conserves,
}: {
  conserves: Record<string, string>;
}) {
  return (
    <form action={effacerRechercheBibliotheque}>
      <Caches valeurs={conserves} />
      <Capsule type="submit" couleur="lilas" icone="croix">
        Effacer la recherche
      </Capsule>
    </form>
  );
}

/** Recherche (envoyée en POST) puis filtres (dans l’adresse). Tout marche sans JavaScript. */
export function BarreDocuments({
  terme,
  conserves,
  espaces,
  auteurs,
}: {
  terme: string;
  conserves: Record<string, string>;
  espaces: readonly OptionListe[];
  auteurs: readonly OptionListe[];
}) {
  const actifs = Object.keys(conserves).length;

  return (
    <div className={barre.barre}>
      <search>
        <form
          key={terme}
          action={rechercherBibliotheque}
          className={styles.recherche}
        >
          <Caches valeurs={conserves} />
          <Champ
            label="Titre, description ou nom de fichier"
            name="recherche"
            type="search"
            maxLength={100}
            autoComplete="off"
            enterKeyHint="search"
            defaultValue={terme}
          />
          <Capsule type="submit" className={styles.envoyer}>
            Rechercher
          </Capsule>
        </form>
      </search>

      {terme ? (
        <div className={barre.enCours}>
          <p>{`Recherche en cours\u00A0: «\u00A0${terme}\u00A0»`}</p>
          <EffacerRechercheDocuments conserves={conserves} />
        </div>
      ) : null}

      <details className={barre.filtres}>
        <summary>
          Filtres et tri
          {actifs > 0
            ? ` (${actifs}\u00A0${actifs > 1 ? "actifs" : "actif"})`
            : ""}
        </summary>
        <form
          key={JSON.stringify(conserves)}
          action={CHEMIN_BIBLIOTHEQUE}
          method="get"
          className={barre.grille}
        >
          <ListeDeroulante
            label="Espace"
            name="espace"
            invite="Tous les espaces"
            options={espaces}
            defaultValue={conserves.espace ?? ""}
          />
          <ListeDeroulante
            label="Type de fichier"
            name="type"
            invite="Tous les types"
            options={OPTIONS_TYPE}
            defaultValue={conserves.type ?? ""}
          />
          <ListeDeroulante
            label="Auteur"
            name="auteur"
            invite="Tous les auteurs"
            options={auteurs}
            defaultValue={conserves.auteur ?? ""}
          />
          <ListeDeroulante
            label="Visibilité"
            name="visibilite"
            invite="Toutes les visibilités"
            options={VISIBILITES_DOCUMENT.map((valeur) => ({
              valeur,
              libelle: LIBELLES_VISIBILITE_DOCUMENT[valeur],
            }))}
            defaultValue={conserves.visibilite ?? ""}
          />
          <Champ
            label="Déposé à partir du"
            name="du"
            type="date"
            defaultValue={conserves.du}
          />
          <Champ
            label="Déposé jusqu’au"
            name="au"
            type="date"
            defaultValue={conserves.au}
          />
          <ListeDeroulante
            label="Trier par"
            name="tri"
            invite={null}
            options={TRIS_DOCUMENT.map((valeur) => ({
              valeur,
              libelle: LIBELLES_TRI_DOCUMENT[valeur],
            }))}
            defaultValue={conserves.tri ?? "MODIFICATION"}
          />
          <div className={barre.commandes}>
            <Capsule type="submit">Appliquer</Capsule>
            {actifs > 0 ? (
              <Capsule href={lienBibliotheque()} couleur="lilas" icone="croix">
                Retirer les filtres
              </Capsule>
            ) : null}
          </div>
        </form>
      </details>
    </div>
  );
}
