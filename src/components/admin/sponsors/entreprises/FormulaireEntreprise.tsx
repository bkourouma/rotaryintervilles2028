"use client";

import { useActionState, useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  LIBELLES_ORIGINE_ENTREPRISE,
  ORIGINES_ENTREPRISE,
} from "@/server/sponsors/constantes";

import { ETAT_INITIAL, erreursHorsChamps } from "../../etatFormulaire";
import { apostrophes, neutraliser } from "../../format";
import { CHEMIN_NOUVELLE_ENTREPRISE } from "../chemins";
import { soumettreEntreprise } from "./creation";
import styles from "./Entreprises.module.css";

const CHAMPS = [
  "raisonSociale",
  "nomPublic",
  "secteur",
  "siteWeb",
  "adresse",
  "origine",
  "porteurId",
  "notes",
];

export function FormulaireEntreprise({
  porteurs,
}: {
  porteurs: readonly { id: string; nom: string }[];
}) {
  const [etat, soumettre, attente] = useActionState(
    soumettreEntreprise,
    ETAT_INITIAL,
    CHEMIN_NOUVELLE_ENTREPRISE,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  const generales = erreursHorsChamps(etat, CHAMPS);
  const erreur = (champ: string) => {
    const messages = etat.erreurs?.[champ]?.map(neutraliser).join(" ");
    return messages && apostrophes(messages);
  };
  const valeur = (champ: string) => etat.valeurs?.[champ];

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  return (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined}>
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="L’entreprise n’a pas été créée">
          {generales.length > 0
            ? generales.map((message) => <p key={message}>{espacer(apostrophes(message))}</p>)
            : "Corrigez le champ signalé ci-dessous, puis recommencez."}
        </Bandeau>
      ) : null}
      <Champ
        label="Raison sociale"
        name="raisonSociale"
        required
        minLength={2}
        maxLength={150}
        autoComplete="off"
        defaultValue={valeur("raisonSociale")}
        erreur={erreur("raisonSociale")}
      />
      <Champ
        label="Nom public"
        aide="Celui affiché sur le site, s’il diffère de la raison sociale."
        name="nomPublic"
        maxLength={150}
        autoComplete="off"
        defaultValue={valeur("nomPublic")}
        erreur={erreur("nomPublic")}
      />
      <Champ
        label="Secteur"
        name="secteur"
        maxLength={80}
        autoComplete="off"
        defaultValue={valeur("secteur")}
        erreur={erreur("secteur")}
      />
      <Champ
        label="Site web"
        aide="Adresse complète, commençant par https://"
        name="siteWeb"
        inputMode="url"
        maxLength={300}
        autoComplete="off"
        autoCapitalize="none"
        defaultValue={valeur("siteWeb")}
        erreur={erreur("siteWeb")}
      />
      <Champ
        label="Adresse"
        name="adresse"
        maxLength={300}
        autoComplete="off"
        defaultValue={valeur("adresse")}
        erreur={erreur("adresse")}
      />
      <ListeDeroulante
        label="Origine"
        name="origine"
        invite={null}
        defaultValue={valeur("origine") ?? "DEMARCHAGE"}
        options={ORIGINES_ENTREPRISE.map((origine) => ({
          valeur: origine,
          libelle: LIBELLES_ORIGINE_ENTREPRISE[origine],
        }))}
        erreur={erreur("origine")}
      />
      <ListeDeroulante
        label="Porteur du dossier"
        aide="La personne qui suit l’entreprise et reçoit ses rappels de relance."
        name="porteurId"
        invite="Aucun pour le moment"
        defaultValue={valeur("porteurId") ?? ""}
        options={porteurs.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
        erreur={erreur("porteurId")}
      />
      <ZoneTexte
        label="Notes"
        name="notes"
        rows={4}
        maxLength={5000}
        defaultValue={valeur("notes")}
        erreur={erreur("notes")}
      />
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Création en cours" : "Créer l’entreprise"}
      </Capsule>
    </form>
  );
}
