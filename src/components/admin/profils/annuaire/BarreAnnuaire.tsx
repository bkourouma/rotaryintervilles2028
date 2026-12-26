import barre from "@/components/admin/recherche/BarreListe.module.css";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { COMMISSIONS } from "@/server/projet/referentiel";

import { effacerRechercheAnnuaire, rechercherAnnuaire } from "./actions";
import styles from "./Annuaire.module.css";
import type { FiltresRecherche } from "./memoire";

export function EffacerFiltres() {
  return (
    <form action={effacerRechercheAnnuaire}>
      <Capsule type="submit" couleur="lilas" icone="croix">
        Effacer les filtres
      </Capsule>
    </form>
  );
}

/** Un seul formulaire, envoyé en POST : il marche sans JavaScript, volet fermé compris. */
export function BarreAnnuaire({ filtres }: { filtres: FiltresRecherche }) {
  const caches = [filtres.commission, filtres.club].filter(Boolean).length;
  return (
    <search>
      {/* La clé remet les champs à jour quand la mémoire change. */}
      <form key={JSON.stringify(filtres)} action={rechercherAnnuaire} className={styles.recherche}>
        <Champ
          label="Nom ou prénoms"
          name="nom"
          type="search"
          maxLength={100}
          autoComplete="off"
          enterKeyHint="search"
          defaultValue={filtres.nom}
        />
        <Capsule type="submit" className={styles.envoyer}>
          Rechercher
        </Capsule>
        <details className={`${barre.filtres} ${styles.volet}`}>
          <summary>
            Commission et club
            {caches > 0 ? ` (${caches}\u00A0${caches > 1 ? "actifs" : "actif"})` : ""}
          </summary>
          <div className={styles.champs}>
            <ListeDeroulante
              label="Commission"
              name="commission"
              invite="Toutes les commissions"
              options={COMMISSIONS.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
              defaultValue={filtres.commission}
            />
            <Champ
              label="Club"
              name="club"
              type="search"
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              defaultValue={filtres.club}
            />
          </div>
        </details>
      </form>
    </search>
  );
}
