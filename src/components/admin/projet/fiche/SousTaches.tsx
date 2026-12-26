"use client";

import { type FormEvent, type ReactNode, useActionState, useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";

import { ConfirmationAction } from "../../ConfirmationAction";
import { CHAMP_RETOUR, ETAT_INITIAL, type ActionFormulaire } from "../../etatFormulaire";
import { neutraliser } from "../../format";
import { CorpsFormulaire } from "../../FormulaireAction";
import { Depliant } from "./Depliant";
import styles from "./Fiche.module.css";
import { retenirReprise, repriseAttendue } from "./reprise";
import { nouvelOrdre } from "./saisie";
import {
  soumettreAjoutSousTache,
  soumettreCochage,
  soumettreOrdre,
  soumettreRenommage,
  soumettreSuppressionSousTache,
} from "./soumissions";

export interface SousTacheVue {
  id: string;
  libelle: string;
  faite: boolean;
  /** « Cochée par … le … », déjà mis en forme. */
  trace: string | null;
}

interface PropsSousTaches {
  activiteId: string;
  sousTaches: readonly SousTacheVue[];
  peutCocher: boolean;
  peutGerer: boolean;
  retour: string;
}

const MAXIMUM = 100;

export function SousTaches({
  activiteId,
  sousTaches,
  peutCocher,
  peutGerer,
  retour,
}: PropsSousTaches) {
  const zone = useRef<HTMLDivElement>(null);
  const signature = sousTaches.map((t) => `${t.id}:${t.faite}:${t.libelle}`).join("|");

  // La liste a changé après un geste : le focus revient sur ce geste (cocher la suivante,
  // saisir la suivante) au lieu de rester sur l’annonce en haut de page. La page est remontée
  // après l’action : le geste est retenu hors du composant.
  useEffect(() => {
    const cible = repriseAttendue(activiteId, signature);
    if (cible) zone.current?.querySelector<HTMLElement>(cible)?.focus();
  }, [activiteId, signature]);

  function retenir({ target }: FormEvent) {
    const cible = (target as HTMLElement).closest<HTMLElement>("[data-reprise]")?.dataset.reprise;
    if (cible) retenirReprise(activiteId, cible, signature);
  }

  const ids = sousTaches.map(({ id }) => id);
  return (
    <div ref={zone} onSubmitCapture={retenir} className={styles.pile}>
      {sousTaches.length === 0 ? (
        <p>
          {peutGerer
            ? "Aucune sous-tâche. Ajoutez la première ci-dessous."
            : "Aucune sous-tâche."}
        </p>
      ) : (
        <ul className={styles.liste}>
          {sousTaches.map((sousTache, rang) => (
            <Ligne
              key={sousTache.id}
              sousTache={sousTache}
              rang={rang}
              ids={ids}
              activiteId={activiteId}
              peutCocher={peutCocher}
              peutGerer={peutGerer}
              retour={retour}
            />
          ))}
        </ul>
      )}
      {peutGerer ? (
        sousTaches.length >= MAXIMUM ? (
          <p>La liste est pleine&nbsp;: {MAXIMUM} sous-tâches au plus.</p>
        ) : (
          <div id="ajout-sous-tache" data-reprise="#ajout-sous-tache input[name=libelle]">
            <Ajout activiteId={activiteId} retour={retour} />
          </div>
        )
      ) : null}
    </div>
  );
}

function Ajout({ activiteId, retour }: { activiteId: string; retour: string }) {
  const [etat, soumettre, attente] = useActionState(
    soumettreAjoutSousTache,
    ETAT_INITIAL,
    `${retour}#ajout-sous-tache`,
  );
  return (
    <CorpsFormulaire
      etat={etat}
      soumettre={soumettre}
      attente={attente}
      retour={retour}
      champs={{ activiteId }}
      saisies={[{ nom: "libelle", label: "Nouvelle sous-tâche", maxLength: 200, required: true }]}
      envoyer="Ajouter la sous-tâche"
      enCours="Ajout…"
    />
  );
}

/** Un bouton qui est à lui seul un formulaire ; le refus s’affiche sous lui. */
function Geste({
  action,
  champs,
  retour,
  ancre,
  children,
  ...bouton
}: {
  action: ActionFormulaire;
  /** Unique par bouton : sans JavaScript, React rend le refus au seul formulaire envoyé. */
  ancre: string;
  champs: Record<string, string>;
  retour: string;
  children: ReactNode;
  id?: string;
  className: string;
  "aria-pressed"?: boolean;
}) {
  const [etat, soumettre, attente] = useActionState(action, ETAT_INITIAL, `${retour}#${ancre}`);
  return (
    <form action={soumettre} className={styles.geste}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      <button type="submit" aria-busy={attente || undefined} disabled={attente} {...bouton}>
        {children}
      </button>
      {etat.erreurs ? (
        <Bandeau type="erreur" titre="L’action n’a pas été faite">
          {Object.values(etat.erreurs)
            .flat()
            .map((message) => (
              <p key={message}>{neutraliser(message)}</p>
            ))}
          <a href={retour} className={styles.lien}>
            Actualiser la page
          </a>
        </Bandeau>
      ) : null}
    </form>
  );
}

const Coche = () => (
  <span className={styles.coche} aria-hidden="true">
    <svg viewBox="0 0 18 18">
      <path d="M3.5 9.5l4 4 7-9" />
    </svg>
  </span>
);

function Ligne({
  sousTache: { id, libelle, faite, trace },
  rang,
  ids,
  activiteId,
  peutCocher,
  peutGerer,
  retour,
}: {
  sousTache: SousTacheVue;
  rang: number;
  ids: string[];
  activiteId: string;
  peutCocher: boolean;
  peutGerer: boolean;
  retour: string;
}) {
  const [etat, renommer, attente] = useActionState(
    soumettreRenommage,
    ETAT_INITIAL,
    `${retour}#renommer-${id}`,
  );
  const refuse = etat.erreurs !== undefined;
  const nom = `la sous-tâche « ${libelle} »`;

  return (
    <li className={styles.sousTache}>
      {peutCocher ? (
        <div data-reprise={`#cocher-${id}`}>
          <Geste
            action={soumettreCochage}
            champs={{ id, faite: String(!faite) }}
            retour={retour}
            ancre={`cocher-${id}`}
            id={`cocher-${id}`}
            className={styles.bascule}
            aria-pressed={faite}
          >
            <Coche />
            <span className={styles.libelle}>{libelle}</span>
          </Geste>
        </div>
      ) : (
        <p className={styles.bascule} data-faite={faite}>
          <Coche />
          <span className={styles.libelle}>
            <span className="lecteur-seul">{faite ? "Faite : " : "À faire : "}</span>
            {libelle}
          </span>
        </p>
      )}
      {trace ? <p className={styles.trace}>{trace}</p> : null}

      {peutGerer ? (
        <details className={styles.gerer} open={refuse || undefined} name="gerer-sous-tache">
          <summary id={`gerer-${id}`}>
            Gérer<span className="lecteur-seul"> {nom}</span>
          </summary>
          <div className={styles.commandes} data-reprise={`#gerer-${id}`}>
            {([-1, 1] as const).map((pas) =>
              ids[rang + pas] === undefined ? null : (
                <Geste
                  key={pas}
                  action={soumettreOrdre}
                  champs={{ activiteId, ordre: nouvelOrdre(ids, rang, pas).join(",") }}
                  retour={retour}
                  ancre={`${pas < 0 ? "monter" : "descendre"}-${id}`}
                  className={styles.petit}
                >
                  {pas < 0 ? "Monter" : "Descendre"}
                  <span className="lecteur-seul"> {nom}</span>
                </Geste>
              ),
            )}
            <Depliant
              key={libelle}
              ancre={`renommer-${id}`}
              groupe="sous-tache"
              libelle="Renommer"
              precision={nom}
              refuse={refuse}
            >
              <CorpsFormulaire
                etat={refuse ? etat : { valeurs: { libelle } }}
                soumettre={renommer}
                attente={attente}
                retour={retour}
                champs={{ id }}
                saisies={[
                  { nom: "libelle", label: "Libellé", maxLength: 200, required: true },
                ]}
                envoyer="Enregistrer le libellé"
                enCours="Enregistrement…"
              />
            </Depliant>
            <ConfirmationAction
              ancre={`supprimer-${id}`}
              groupe="sous-tache"
              libelle="Supprimer"
              precision={nom}
              couleurLibelle="lilas"
              action={soumettreSuppressionSousTache}
              retour={retour}
              champs={{ id }}
              envoyer="Supprimer la sous-tâche"
              enCours="Suppression…"
              couleur="corail"
              icone="croix"
            >
              <p>«&nbsp;{libelle}&nbsp;» sera supprimée de la liste. Elle restera citée dans l’historique.</p>
            </ConfirmationAction>
          </div>
        </details>
      ) : null}
    </li>
  );
}
