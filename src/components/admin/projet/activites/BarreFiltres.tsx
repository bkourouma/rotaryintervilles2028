import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import {
  LIBELLES_PRIORITE_ACTIVITE,
  LIBELLES_STATUT_ACTIVITE,
  PRIORITES_ACTIVITE,
  STATUTS_ACTIVITE,
} from "@/server/projet/constantes";
import type { Personne } from "@/server/projet/lectures/vues";
import { type CommissionId, nomCommission } from "@/server/projet/referentiel";

import { CHAMP_RETOUR } from "../../etatFormulaire";
import { accorder } from "../socle/formats";
import { appliquerFiltres, basculerFiltre, effacerFiltres } from "./actions";
import styles from "./BarreFiltres.module.css";
import {
  compterFiltres,
  decrireFiltres,
  type Filtres,
  PERSONNE_SANS_ACTIVITE,
} from "./filtres";

const options = <T extends string>(valeurs: readonly T[], libelles: Record<T, string>) =>
  valeurs.map((valeur) => ({ valeur, libelle: libelles[valeur] }));

/** Un filtre actif absent de la liste s’y ajoute : l’écran ne cache jamais ce qu’il filtre. */
function avecChoix(
  liste: readonly OptionListe[],
  valeur: string | undefined,
  libelle: string,
): readonly OptionListe[] {
  return !valeur || liste.some((option) => option.valeur === valeur)
    ? liste
    : [...liste, { valeur, libelle }];
}

const Retour = ({ retour }: { retour: string }) => (
  <input type="hidden" name={CHAMP_RETOUR} value={retour} />
);

export function EffacerFiltres({ retour }: { retour: string }) {
  return (
    <form action={effacerFiltres}>
      <Retour retour={retour} />
      <Capsule type="submit" couleur="lilas" taille="s" icone="croix">
        Effacer les filtres
      </Capsule>
    </form>
  );
}

function Bascule({
  valeur,
  actif,
  retour,
  children,
}: {
  valeur: "personne" | "enRetard";
  actif: boolean;
  retour: string;
  children: string;
}) {
  return (
    <form action={basculerFiltre}>
      <Retour retour={retour} />
      <input type="hidden" name="bascule" value={valeur} />
      <Capsule
        type="submit"
        couleur={actif ? "jaune" : "lilas"}
        taille="s"
        icone="point"
        aria-pressed={actif}
        className={styles.bascule}
      >
        {children}
      </Capsule>
    </form>
  );
}

interface PropsFiltres {
  filtres: Filtres;
  commissions: readonly CommissionId[];
  personnes: readonly Personne[];
  moi: string;
  /** Vue affichée, avec ses paramètres : on y revient. */
  retour: string;
  /** Faux si l’état vide de la page porte déjà « Effacer les filtres ». */
  effacer: boolean;
}

/** Raccourcis, puis volet des filtres (envoyés en POST). Tout marche sans JavaScript. */
export function BarreFiltres({
  filtres,
  commissions,
  personnes,
  moi,
  retour,
  effacer,
}: PropsFiltres) {
  const actifs = compterFiltres(filtres);
  const cle = JSON.stringify(filtres);
  const nomDe = ({ id, nom }: Personne) => ({
    valeur: id,
    libelle: id === moi ? `${nom} (vous)` : nom,
  });

  return (
    <div className={styles.barre}>
      <div className={styles.raccourcis}>
        <Bascule valeur="personne" actif={filtres.personne === moi} retour={retour}>
          Mes activités
        </Bascule>
        <Bascule valeur="enRetard" actif={filtres.enRetard === true} retour={retour}>
          En retard
        </Bascule>
      </div>

      {/* La clé referme le volet et remet les champs à jour quand les filtres changent. */}
      <details key={cle} className={styles.volet}>
        <summary>
          <span>
            Filtres
            {actifs > 0 ? ` (${accorder(actifs, "actif")})` : null}
          </span>
        </summary>
        <search>
          <form action={appliquerFiltres} className={styles.grille}>
            <Retour retour={retour} />
            {/* La période n’a pas de champ : elle survit au formulaire, « Effacer » l’ôte. */}
            {filtres.periode ? (
              <input type="hidden" name="periode" value={filtres.periode} />
            ) : null}
            <Champ
              label="Texte du titre ou de la description"
              name="texte"
              type="search"
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              defaultValue={filtres.texte}
            />
            <ListeDeroulante
              label="Personne affectée"
              name="personne"
              invite="Toutes les personnes"
              defaultValue={filtres.personne ?? ""}
              options={avecChoix(personnes.map(nomDe), filtres.personne, PERSONNE_SANS_ACTIVITE)}
            />
            <ListeDeroulante
              label="Commission"
              name="commission"
              invite="Toutes les commissions"
              defaultValue={filtres.commission ?? ""}
              options={avecChoix(
                commissions.map((id) => ({ valeur: id, libelle: nomCommission(id) })),
                filtres.commission,
                "Commission non accessible",
              )}
            />
            <ListeDeroulante
              label="Statut"
              name="statut"
              invite="Tous les statuts"
              defaultValue={filtres.statut ?? ""}
              options={options(STATUTS_ACTIVITE, LIBELLES_STATUT_ACTIVITE)}
            />
            <ListeDeroulante
              label="Priorité"
              name="priorite"
              invite="Toutes les priorités"
              defaultValue={filtres.priorite ?? ""}
              options={options(PRIORITES_ACTIVITE, LIBELLES_PRIORITE_ACTIVITE)}
            />
            <Champ
              label="Échéance à partir du"
              name="echeanceDu"
              type="date"
              min="2020-01-01"
              max="2040-12-31"
              defaultValue={filtres.echeanceDu}
            />
            <Champ
              label="Échéance jusqu’au"
              name="echeanceAu"
              type="date"
              min="2020-01-01"
              max="2040-12-31"
              defaultValue={filtres.echeanceAu}
            />
            <ChoixCapsules
              legende="Retard"
              type="checkbox"
              name="enRetard"
              defaultValue={filtres.enRetard ? "on" : undefined}
              options={[{ valeur: "on", libelle: "En retard seulement" }]}
            />
            <div className={styles.commandes}>
              <Capsule type="submit" icone="coche">
                Appliquer les filtres
              </Capsule>
            </div>
          </form>
        </search>
      </details>

      {actifs > 0 ? (
        <div className={styles.actifs}>
          <p>
            Filtres actifs&nbsp;: {decrireFiltres(filtres, personnes, moi).join(", ")}
          </p>
          {effacer ? <EffacerFiltres retour={retour} /> : null}
        </div>
      ) : null}
    </div>
  );
}
