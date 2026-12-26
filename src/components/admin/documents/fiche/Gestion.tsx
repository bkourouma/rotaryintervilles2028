// Commandes de la fiche : informations, rangement, statut, visibilité, corbeille.
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";
import { JOURS_CORBEILLE } from "@/server/documents/constantes";
import type { DetailDocument } from "@/server/documents/lectures/documents";
import type { Personne } from "@/server/documents/lectures/vues";

import {
  soumettreDeplacement,
  soumettreStatut,
  soumettreSuppression,
  soumettreVisibilite,
} from "./actions";
import {
  commissionsConnues,
  descriptionVisibilite,
  lienFiche,
  optionsDeVisibilite,
  optionsStatut,
  texteCorbeille,
  TEXTE_DEPLACEMENT,
  TEXTE_VISIBILITE,
  TEXTES_STATUT,
  type Option,
  valeurEspace,
} from "./affichage";
import { Case } from "./Champs";
import styles from "./Fiche.module.css";

// L’espace visé n’est pas connu avant l’envoi : le moteur refuse un choix impossible.
const TOUTES_VISIBILITES = optionsDeVisibilite(commissionsConnues[0]);

export interface Destination {
  nom: string;
  options: Option[];
}

export function Commandes({
  document,
  destinations,
  comptes,
}: {
  document: DetailDocument;
  destinations: Destination[];
  /** Comptes proposés pour « Personnes désignées ». */
  comptes: Personne[];
}) {
  const { id, droits, espace } = document;
  const retour = lienFiche(id);
  const statuts = optionsStatut(document.statutsPossibles, document.statut);
  const nommes = new Set((document.acces ?? []).map((p) => p.id));

  return (
    <div className={styles.commandes}>
      {droits.deplacer && destinations.length > 0 ? (
        <ConfirmationAction
          ancre="deplacer"
          groupe="gestion"
          libelle="Déplacer"
          precision="ce document"
          couleurLibelle="lilas"
          action={soumettreDeplacement}
          retour={retour}
          champs={{ id, espaceActuel: valeurEspace(espace.commission) }}
          envoyer="Confirmer le déplacement"
          enCours="Déplacement…"
        >
          <div className={styles.champs}>
            <Texte serre>{TEXTE_DEPLACEMENT}</Texte>
            <ListeDeroulante
              label="Nouvel emplacement"
              name="destination"
              required
            >
              {destinations.map((destination) => (
                <optgroup key={destination.nom} label={destination.nom}>
                  {destination.options.map((option) => (
                    <option key={option.valeur} value={option.valeur}>
                      {option.libelle}
                    </option>
                  ))}
                </optgroup>
              ))}
            </ListeDeroulante>
            {droits.changerVisibilite && destinations.length > 1 ? (
              <ListeDeroulante
                label="Visibilité dans un autre espace"
                name="visibilite"
                invite="Conserver la visibilité actuelle"
                options={TOUTES_VISIBILITES}
                aide="Pris en compte seulement si vous changez d’espace."
              />
            ) : null}
          </div>
        </ConfirmationAction>
      ) : null}

      {droits.changerStatut && statuts.length > 0 ? (
        <ConfirmationAction
          ancre="statut"
          groupe="gestion"
          libelle="Changer le statut"
          precision="de ce document"
          couleurLibelle="lilas"
          action={soumettreStatut}
          retour={retour}
          champs={{ id }}
          envoyer="Confirmer le statut"
          enCours="Enregistrement…"
        >
          <div className={styles.champs}>
            {statuts.map((statut) => (
              <Texte key={statut.valeur} serre>
                {TEXTES_STATUT[statut.valeur as keyof typeof TEXTES_STATUT]}
              </Texte>
            ))}
            <ListeDeroulante
              label="Nouveau statut"
              name="statut"
              required
              options={statuts}
            />
          </div>
        </ConfirmationAction>
      ) : null}

      {droits.changerVisibilite ? (
        <ConfirmationAction
          ancre="visibilite"
          groupe="gestion"
          libelle="Changer qui voit"
          precision="ce document"
          couleurLibelle="lilas"
          action={soumettreVisibilite}
          retour={retour}
          champs={{ id }}
          envoyer="Confirmer la visibilité"
          enCours="Enregistrement…"
        >
          <div className={styles.champs}>
            <Texte serre>{TEXTE_VISIBILITE}</Texte>
            {document.visibilitesPossibles.map((v) => (
              <Texte key={v} serre>
                {`${optionsDeVisibilite(espace.commission).find((o) => o.valeur === v)?.libelle} : ${descriptionVisibilite(v, espace.commission)}.`}
              </Texte>
            ))}
            <ListeDeroulante
              label="Qui voit ce document"
              name="visibilite"
              invite={null}
              defaultValue={document.visibilite}
              options={optionsDeVisibilite(espace.commission)}
            />
            {comptes.length > 0 ? (
              <fieldset className={`${styles.champs} ${styles.designes}`}>
                <legend>Personnes désignées</legend>
                {comptes.map((compte) => (
                  <Case
                    key={compte.id}
                    nom="acces"
                    valeur={compte.id}
                    libelle={compte.nom}
                    coche={nommes.has(compte.id)}
                  />
                ))}
              </fieldset>
            ) : null}
          </div>
        </ConfirmationAction>
      ) : null}

      {droits.supprimer ? (
        <ConfirmationAction
          ancre="corbeille"
          groupe="gestion"
          libelle="Mettre à la corbeille"
          precision="ce document"
          couleurLibelle="lilas"
          action={soumettreSuppression}
          retour={retour}
          champs={{ id }}
          envoyer="Confirmer la mise à la corbeille"
          enCours="Mise à la corbeille…"
          couleur="corail"
        >
          <Texte serre>{texteCorbeille(JOURS_CORBEILLE)}</Texte>
        </ConfirmationAction>
      ) : null}
    </div>
  );
}
