"use client";

import { useActionState, useMemo, useState, useSyncExternalStore } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import { COMMISSIONS } from "@/server/projet/referentiel";

import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import { neutraliser } from "../../format";
import type { EtatProjet } from "../socle/conclure";
import styles from "./Reunions.module.css";
import {
  erreurAffichee,
  erreurDeListe,
  lignesVides,
  type ValeursCompteRendu,
  valeursAffichees,
} from "./saisies";
import { soumettreCreation, soumettreModification } from "./soumissions";

interface Props {
  /** Absent : création. */
  id?: string;
  retour: string;
  initial: ValeursCompteRendu;
  /** Commissions où le compte peut écrire ; valeur vide : plénière. */
  commissions: readonly OptionListe[];
  comptes: readonly { id: string; nom: string }[];
}

const sansAbonnement = () => () => {};

export function FormulaireCompteRendu({ id, retour, initial, commissions, comptes }: Props) {
  const [etat, soumettre, attente] = useActionState(
    id ? soumettreModification : soumettreCreation,
    ETAT_INITIAL as EtatProjet,
    retour,
  );
  // Chaque réponse remonte les champs : la réinitialisation du formulaire par React ne doit
  // pas effacer les saisies rendues.
  const [suivi, setSuivi] = useState({ etat, version: 0, ajoutees: 0 });
  if (suivi.etat !== etat) setSuivi({ etat, version: suivi.version + 1, ajoutees: 0 });
  const avecScript = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  // Le bandeau ne répète pas les messages déjà placés sous les champs.
  const pourBandeau = useMemo(
    () =>
      etat.erreurs
        ? {
            erreurs: Object.fromEntries(
              Object.entries(etat.erreurs).filter(([cle]) => !erreurAffichee(cle)),
            ),
          }
        : etat,
    [etat],
  );

  const valeurs = valeursAffichees(initial, etat.listes);
  const actions = [...valeurs.actions, ...lignesVides(suivi.ajoutees)];
  const erreur = (cle: string) => etat.erreurs?.[cle]?.map(neutraliser).join(" ");
  const optionsComptes = comptes.map((c) => ({ valeur: c.id, libelle: c.nom }));

  return (
    <CorpsFormulaire
      etat={pourBandeau}
      soumettre={soumettre}
      attente={attente}
      retour={retour}
      champs={id ? { id } : {}}
      envoyer={id ? "Enregistrer le brouillon" : "Créer le brouillon"}
      enCours="Enregistrement…"
    >
      <div className={styles.champs} key={suivi.version}>
        <Champ
          name="titre"
          label="Titre de la réunion"
          required
          maxLength={150}
          defaultValue={valeurs.titre}
          erreur={erreur("titre")}
        />
        <ListeDeroulante
          name="commission"
          label="Commission"
          invite={null}
          options={commissions}
          defaultValue={valeurs.commission}
          erreur={erreur("commission")}
        />
        <div className={styles.paire}>
          <Champ
            type="date"
            name="date"
            label="Date"
            required
            defaultValue={valeurs.date}
            erreur={erreur("date")}
          />
          <Champ
            name="lieu"
            label="Lieu (facultatif)"
            maxLength={200}
            defaultValue={valeurs.lieu}
            erreur={erreur("lieu")}
          />
        </div>
        <Champ
          type="url"
          name="lienVisio"
          label="Lien de visioconférence (facultatif)"
          aide="Commence par https://."
          inputMode="url"
          maxLength={500}
          defaultValue={valeurs.lienVisio}
          erreur={erreur("lienVisio")}
        />
        <ZoneTexte
          name="ordreDuJour"
          label="Ordre du jour (facultatif)"
          rows={4}
          maxLength={5000}
          defaultValue={valeurs.ordreDuJour}
          erreur={erreur("ordreDuJour")}
        />

        <details
          className={styles.repli}
          open={
            comptes.length <= 8 || Boolean(erreurDeListe(etat.erreurs, "presentIds", "Présent"))
          }
        >
          <summary>
            Personnes présentes
            {valeurs.presentIds.length > 0 ? ` (${valeurs.presentIds.length} cochées)` : ""}
          </summary>
          <ChoixCapsules
            type="checkbox"
            name="presentIds"
            legende={<span className="lecteur-seul">Personnes présentes</span>}
            options={optionsComptes}
            defaultValue={valeurs.presentIds}
            erreur={erreurDeListe(etat.erreurs, "presentIds", "Présent")}
          />
        </details>
        <ZoneTexte
          name="invites"
          label="Invités sans compte (facultatif)"
          aide="Un nom par ligne."
          rows={3}
          defaultValue={valeurs.invites}
          erreur={erreurDeListe(etat.erreurs, "invites", "Invité")}
        />
        <ZoneTexte
          name="decisions"
          label="Décisions (facultatif)"
          aide="Une décision par ligne."
          rows={5}
          defaultValue={valeurs.decisions}
          erreur={erreurDeListe(etat.erreurs, "decisions", "Décision")}
        />

        <fieldset className={styles.groupe}>
          <legend>Actions décidées</legend>
          <p>
            Une ligne par action. Les lignes laissées vides sont ignorées. Après la publication,
            chaque action peut devenir une activité.
          </p>
          <ol className={styles.lignes}>
            {actions.map((action, rang) => (
              <li key={action.id || `nouvelle-${rang}`} className={styles.ligne}>
                <input type="hidden" name="actionId" value={action.id} />
                <Champ
                  name="actionLibelle"
                  label={`Action ${rang + 1}`}
                  maxLength={150}
                  defaultValue={action.libelle}
                  erreur={erreur(`actions.${rang}.libelle`)}
                />
                <ListeDeroulante
                  name="actionCommission"
                  label={
                    <>
                      Commission
                      <span className="lecteur-seul"> de l’action {rang + 1}</span>
                    </>
                  }
                  invite="Celle de la réunion"
                  options={COMMISSIONS.map((c) => ({ valeur: c.id, libelle: c.nom }))}
                  defaultValue={action.commission}
                  erreur={erreur(`actions.${rang}.commission`)}
                />
                <div className={styles.paire}>
                  <ListeDeroulante
                    name="actionResponsable"
                    label={
                      <>
                        Responsable
                        <span className="lecteur-seul"> de l’action {rang + 1}</span>
                      </>
                    }
                    invite="Personne pour l’instant"
                    options={optionsComptes}
                    defaultValue={action.responsable}
                    erreur={erreur(`actions.${rang}.responsableId`)}
                  />
                  <Champ
                    type="date"
                    name="actionEcheance"
                    label={
                      <>
                        Échéance
                        <span className="lecteur-seul"> de l’action {rang + 1}</span>
                      </>
                    }
                    defaultValue={action.echeance}
                    erreur={erreur(`actions.${rang}.echeance`)}
                  />
                </div>
                {action.convertie ? (
                  <p>Devenue une activité&nbsp;: elle ne peut pas être retirée.</p>
                ) : action.id ? (
                  <ChoixCapsules
                    type="checkbox"
                    name="actionRetirer"
                    legende={<span className="lecteur-seul">Retrait de l’action {rang + 1}</span>}
                    options={[{ valeur: action.id, libelle: "Retirer à l’enregistrement" }]}
                    defaultValue={action.retirer ? [action.id] : []}
                  />
                ) : null}
              </li>
            ))}
          </ol>
          {avecScript ? (
            <Capsule
              couleur="lilas"
              taille="s"
              icone="point"
              onClick={() => setSuivi((s) => ({ ...s, ajoutees: s.ajoutees + 1 }))}
            >
              Ajouter une ligne
            </Capsule>
          ) : null}
        </fieldset>
      </div>
    </CorpsFormulaire>
  );
}
