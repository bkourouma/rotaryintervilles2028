"use client";

import { useActionState, useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  LIBELLES_PRIORITE_ACTIVITE,
  PRIORITES_ACTIVITE,
} from "@/server/projet/constantes";

import { CHAMP_RETOUR } from "../../etatFormulaire";
import { neutraliser } from "../../format";
import type { EtatProjet } from "../socle/conclure";
import styles from "./Fiche.module.css";
import { erreursDuChamp, erreursGenerales } from "./saisie";
import { soumettreCreation, soumettreModification } from "./soumissions";

export interface ValeursActivite {
  titre: string;
  description: string;
  responsableId: string;
  participantIds: string[];
  priorite: string;
  dateDebut: string;
  echeance: string;
  jalonId: string;
  etiquettes: string;
}

interface PropsFormulaireActivite {
  /** Absent : création. */
  id?: string;
  commission: string;
  comptes: readonly { id: string; nom: string }[];
  jalons: readonly { valeur: string; libelle: string }[];
  initiales: ValeursActivite;
  /** Adresse de ce formulaire, choix de la commission compris (envoi sans JavaScript). */
  adresse: string;
  /** Fiche à retrouver après l’enregistrement ou l’abandon. */
  retour: string;
}

export function FormulaireActivite({
  id,
  commission,
  comptes,
  jalons,
  initiales,
  adresse,
  retour,
}: PropsFormulaireActivite) {
  const [etat, soumettre, attente] = useActionState<EtatProjet, FormData>(
    id ? soumettreModification : soumettreCreation,
    {},
    adresse,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  // Après un refus, les saisies reviennent telles qu’elles ont été envoyées.
  const lu = (nom: Exclude<keyof ValeursActivite, "participantIds">) =>
    etat.listes ? (etat.valeurs?.[nom] ?? "") : initiales[nom];
  const participants = etat.listes?.participantIds ?? initiales.participantIds;
  const erreur = (champ: string) =>
    erreursDuChamp(etat.erreurs, champ).map(neutraliser).join(" ") || undefined;
  const generales = erreursGenerales(etat.erreurs);

  return (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined} noValidate>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      <input type="hidden" name="commission" value={commission} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="L’activité n’a pas été enregistrée">
          {generales.length > 0 ? (
            generales.map((message) => <p key={message}>{neutraliser(message)}</p>)
          ) : (
            <p>Corrigez les champs signalés ci-dessous. Vos saisies sont conservées.</p>
          )}
        </Bandeau>
      ) : null}

      <Champ
        name="titre"
        label="Titre"
        maxLength={150}
        required
        autoComplete="off"
        defaultValue={lu("titre")}
        erreur={erreur("titre")}
      />
      <ZoneTexte
        name="description"
        label="Description"
        aide="Facultative : ce qu’il faut faire et le résultat attendu."
        rows={5}
        maxLength={5000}
        defaultValue={lu("description")}
        erreur={erreur("description")}
      />
      <ListeDeroulante
        name="responsableId"
        label="Responsable"
        invite="Personne pour l’instant"
        options={comptes.map((c) => ({ valeur: c.id, libelle: c.nom }))}
        defaultValue={lu("responsableId")}
        erreur={erreur("responsableId")}
      />
      {comptes.length > 0 ? (
        <ChoixCapsules
          key={participants.join()}
          type="checkbox"
          name="participantIds"
          legende="Participants"
          options={comptes.map((c) => ({ valeur: c.id, libelle: c.nom }))}
          defaultValue={participants}
          erreur={erreur("participantIds")}
        />
      ) : (
        <p>
          Aucune personne ne peut encore être affectée&nbsp;: un administrateur doit d’abord ajouter des
          membres à cette commission.
        </p>
      )}
      <ChoixCapsules
        key={lu("priorite")}
        name="priorite"
        legende="Priorité"
        options={PRIORITES_ACTIVITE.map((valeur) => ({
          valeur,
          libelle: LIBELLES_PRIORITE_ACTIVITE[valeur],
        }))}
        defaultValue={lu("priorite")}
        erreur={erreur("priorite")}
      />
      <div className={styles.dates}>
        <Champ
          type="date"
          name="dateDebut"
          label="Date de début"
          min="2020-01-01"
          max="2040-12-31"
          defaultValue={lu("dateDebut")}
          erreur={erreur("dateDebut")}
        />
        <Champ
          type="date"
          name="echeance"
          label="Échéance"
          min="2020-01-01"
          max="2040-12-31"
          defaultValue={lu("echeance")}
          erreur={erreur("echeance")}
        />
      </div>
      <ListeDeroulante
        name="jalonId"
        label="Jalon"
        aide="L’étape de la feuille de route que cette activité prépare."
        invite="Aucun jalon"
        options={jalons}
        defaultValue={lu("jalonId")}
        erreur={erreur("jalonId")}
      />
      <Champ
        name="etiquettes"
        label="Étiquettes"
        aide="Facultatives, séparées par des virgules. 10 au plus."
        autoComplete="off"
        defaultValue={lu("etiquettes")}
        erreur={erreur("etiquettes")}
      />
      <div className={styles.commandes}>
        <Capsule type="submit" couleur="terre" icone="coche" disabled={attente}>
          {attente ? "Enregistrement…" : id ? "Enregistrer les changements" : "Créer l’activité"}
        </Capsule>
        <Capsule href={retour} couleur="lilas" icone="retour">
          Revenir sans enregistrer
        </Capsule>
      </div>
    </form>
  );
}
