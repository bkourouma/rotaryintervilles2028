import { apostrophes } from "@/components/admin/format";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { ETAPES_SPONSOR, LIBELLES_ETAPE_SPONSOR } from "@/server/sponsors/constantes";
import { FORMATS_INTERET, LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

import { Segments } from "../../projet/activites/Segments";
import { CHEMIN_ENTREPRISES, CHEMIN_ETAPES } from "../chemins";
import styles from "./Entreprises.module.css";
import {
  compterFiltres,
  decrireFiltres,
  type FiltresEntreprisesEcran,
  LONGUEUR_MAX_SECTEUR,
} from "./memoire";
import { effacerFiltresEntreprises, rechercherEntreprises } from "./memoriser";

export type VueEntreprises = "liste" | "etapes";

export function VuesEntreprises({ courant }: { courant: VueEntreprises }) {
  return (
    <Segments
      nom="Présentation"
      courant={courant}
      segments={[
        { cle: "liste", libelle: "Liste", href: CHEMIN_ENTREPRISES },
        { cle: "etapes", libelle: "Par étape", href: CHEMIN_ETAPES },
      ]}
    />
  );
}

/**
 * Recherche et filtres, envoyés ensemble en POST puis gardés en cookie. Sans JavaScript aussi.
 * `filtres` : ceux qui s’appliquent à la vue (le tableau par étape n’a pas de filtre d’étape).
 */
export function BarreEntreprises({
  vue,
  filtres,
  porteurs,
}: {
  vue: VueEntreprises;
  filtres: FiltresEntreprisesEcran;
  porteurs: readonly { id: string; nom: string }[];
}) {
  const actifs = decrireFiltres(filtres, porteurs);
  const replies = compterFiltres(filtres) - (filtres.recherche ? 1 : 0);

  return (
    <div className={styles.barre}>
      <search>
        {/* La clé remet les champs à jour quand la mémoire change. */}
        <form key={JSON.stringify(filtres)} action={rechercherEntreprises}>
          <input type="hidden" name="vue" value={vue} />
          <div className={styles.recherche}>
            <Champ
              label="Entreprise, secteur ou contact"
              name="recherche"
              type="search"
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              defaultValue={filtres.recherche}
            />
            <Capsule type="submit" taille="s" className={styles.envoyer}>
              Rechercher
            </Capsule>
          </div>
          <details className={styles.filtres}>
            <summary>
              Filtres
              {replies > 0 ? ` (${replies}\u00A0${replies > 1 ? "actifs" : "actif"})` : ""}
            </summary>
            <div className={styles.grille}>
              {vue === "liste" ? (
                <ListeDeroulante
                  label="Étape"
                  name="etape"
                  invite="Toutes"
                  defaultValue={filtres.etape ?? ""}
                  options={ETAPES_SPONSOR.map((valeur) => ({
                    valeur,
                    libelle: LIBELLES_ETAPE_SPONSOR[valeur],
                  }))}
                />
              ) : null}
              <ListeDeroulante
                label="Format de partenariat"
                name="format"
                invite="Tous"
                defaultValue={filtres.format ?? ""}
                options={FORMATS_INTERET.map((valeur) => ({
                  valeur,
                  libelle: apostrophes(LIBELLES_FORMAT_INTERET[valeur]),
                }))}
              />
              <ListeDeroulante
                label="Porteur du dossier"
                name="porteurId"
                invite="Tous"
                defaultValue={filtres.porteurId ?? ""}
                options={porteurs.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
              />
              <Champ
                label="Secteur"
                aide="Le secteur exact, sans tenir compte des accents."
                name="secteur"
                maxLength={LONGUEUR_MAX_SECTEUR}
                autoComplete="off"
                defaultValue={filtres.secteur}
              />
              <ChoixCapsules
                legende="Relances"
                type="checkbox"
                name="relanceDue"
                options={[{ valeur: "oui", libelle: "Relance due seulement" }]}
                defaultValue={filtres.relanceDue ? "oui" : undefined}
              />
              <div className={styles.commandes}>
                <Capsule type="submit">Appliquer</Capsule>
              </div>
            </div>
          </details>
        </form>
      </search>
      {actifs.length > 0 ? (
        <form action={effacerFiltresEntreprises} className={styles.enCours}>
          <input type="hidden" name="vue" value={vue} />
          <p>
            Affichage filtré&nbsp;: {actifs.join(", ")}.
          </p>
          <Capsule type="submit" couleur="lilas" taille="s" icone="croix">
            Effacer les filtres
          </Capsule>
        </form>
      ) : null}
    </div>
  );
}
