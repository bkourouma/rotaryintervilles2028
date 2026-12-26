"use client";

import { useState } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Titre } from "@/components/ui/Titre";
import {
  type CanalMessage,
  type CategorieMessage,
  LIBELLES_TYPE_CIBLE,
} from "@/server/communication/constantes";
import {
  DESTINATAIRES_INSCRITS,
  LIBELLES_DESTINATAIRES_INSCRITS,
  LIBELLES_SELECTION_COMITE,
} from "@/server/communication/validation/audiences";
import {
  CODES_FORMULE,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  LIBELLES_CODE_FORMULE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_QUALITE,
  LIBELLES_ROLE_COMITE,
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_TYPE_DOSSIER,
  QUALITES,
  ROLES_COMITE,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

import { apostrophes } from "../../format";
import { LIBELLES_FILTRE } from "../envois/affichage";
import { PRATIQUE_SANS_ACCORD } from "./affichage";
import { Audience } from "./Audience";
import { erreurDe } from "./champs";
import type { CiblesPermises } from "./cibles";
import { ANCRES, type EtatParcours } from "./etat";
import styles from "./Nouveau.module.css";
import { type NomChamp, premier } from "./saisie";

const options = <T extends string>(valeurs: readonly T[], libelles: Record<T, string>) =>
  valeurs.map((valeur) => ({ valeur, libelle: apostrophes(libelles[valeur]) }));

const TOUS_SAUF_ANNULES = "Sans choix : tous les statuts, sauf les annulés.";

/** Filtres rangés sous « Plus de filtres », qui s’ouvre si l’un d’eux est posé. */
const SECONDAIRES: readonly NomChamp[] = [
  "inscrits-typeDossier",
  "inscrits-qualites",
  "inscrits-club",
  "inscrits-joursArrivee",
  "inscrits-hebergements",
  "inscrits-besoinNavette",
  "inscrits-sortieAgroforesterie",
  "inscrits-apresMidiBogats",
];

interface PropsEtapeDestinataires {
  etat: EtatParcours;
  cibles: CiblesPermises;
  attente: boolean;
}

export function EtapeDestinataires({ etat, cibles, attente }: PropsEtapeDestinataires) {
  const { saisie, erreurs, audience, apercuDe } = etat;
  // Un choix modifié périme l’aperçu : il s’efface, et avec lui le bouton pour continuer. Sans
  // JavaScript, le serveur compare `apercuDe` aux choix reçus.
  const [perime, setPerime] = useState(false);
  const canal = premier(saisie, "canal") as CanalMessage;
  const categorie = premier(saisie, "categorie") as CategorieMessage;
  const cases = (nom: NomChamp, legende: string, choix: ReturnType<typeof options>, aide?: string) => (
    <ChoixCapsules
      type="checkbox"
      name={nom}
      legende={legende}
      aide={aide}
      options={choix}
      defaultValue={saisie[nom]}
      erreur={erreurDe(erreurs, nom)}
    />
  );
  const uneCase = (nom: NomChamp, libelle: string) => (
    <ChoixCapsules
      type="checkbox"
      name={nom}
      legende={libelle}
      options={[{ valeur: "true", libelle: "Oui seulement" }]}
      defaultValue={saisie[nom]}
      erreur={erreurDe(erreurs, nom)}
    />
  );

  return (
    <>
      <div className={styles.champs} onChange={() => setPerime(true)}>
        {categorie === "PRATIQUE" ? <p className={styles.avis}>{PRATIQUE_SANS_ACCORD}</p> : null}
        {cibles.types.length === 1 ? (
          <>
            <input type="hidden" name="type" value={cibles.types[0]} />
            <p>
              {cibles.types[0] === "COMITE" && cibles.selections.length === 1
                ? `Votre compte permet d’écrire ${cibles.commissions.length < 2 ? "à la commission dont vous êtes responsable" : "aux commissions dont vous êtes responsable"}.`
                : `Votre compte permet d’écrire à : ${LIBELLES_TYPE_CIBLE[cibles.types[0]].toLowerCase()}.`}
            </p>
          </>
        ) : (
          <ChoixCapsules
            name="type"
            legende="Écrire à"
            requis
            options={options(cibles.types, LIBELLES_TYPE_CIBLE)}
            defaultValue={premier(saisie, "type")}
            erreur={erreurDe(erreurs, "type")}
          />
        )}

        {cibles.types.includes("INSCRITS") ? (
          <div data-si="INSCRITS" className={styles.champs}>
            <ChoixCapsules
              name="inscrits-destinataires"
              legende="Dans chaque inscription"
              options={options(DESTINATAIRES_INSCRITS, LIBELLES_DESTINATAIRES_INSCRITS)}
              defaultValue={premier(saisie, "inscrits-destinataires") ?? "TOUS"}
              erreur={erreurDe(erreurs, "inscrits-destinataires")}
            />
            {cases(
              "inscrits-statuts",
              LIBELLES_FILTRE.statutInscription,
              options(STATUTS_DOSSIER, LIBELLES_STATUT_DOSSIER),
              TOUS_SAUF_ANNULES,
            )}
            {cases(
              "inscrits-formules",
              LIBELLES_FILTRE.formules,
              options(CODES_FORMULE, LIBELLES_CODE_FORMULE),
              "Sans choix : toutes les formules.",
            )}
            <details
              className={styles.depliant}
              open={SECONDAIRES.some((nom) => saisie[nom] || erreurs?.[nom]) || undefined}
            >
              <summary>Plus de filtres</summary>
              <div className={styles.champs}>
                <ListeDeroulante
                  name="inscrits-typeDossier"
                  label={LIBELLES_FILTRE.typeDossier}
                  invite="Individuelle ou groupe"
                  options={options(TYPES_DOSSIER, LIBELLES_TYPE_DOSSIER)}
                  defaultValue={premier(saisie, "inscrits-typeDossier")}
                  erreur={erreurDe(erreurs, "inscrits-typeDossier")}
                />
                {cases("inscrits-qualites", LIBELLES_FILTRE.qualites, options(QUALITES, LIBELLES_QUALITE))}
                <Champ
                  name="inscrits-club"
                  label={LIBELLES_FILTRE.club}
                  aide="Une partie du nom suffit."
                  maxLength={100}
                  autoComplete="off"
                  defaultValue={premier(saisie, "inscrits-club")}
                  erreur={erreurDe(erreurs, "inscrits-club")}
                />
                {cases(
                  "inscrits-joursArrivee",
                  LIBELLES_FILTRE.joursArrivee,
                  options(JOURS_ARRIVEE, LIBELLES_JOUR_ARRIVEE),
                )}
                {cases(
                  "inscrits-hebergements",
                  LIBELLES_FILTRE.hebergements,
                  options(HEBERGEMENTS, LIBELLES_HEBERGEMENT),
                )}
                {uneCase("inscrits-besoinNavette", LIBELLES_FILTRE.besoinNavette)}
                {uneCase("inscrits-sortieAgroforesterie", LIBELLES_FILTRE.sortieAgroforesterie)}
                {uneCase("inscrits-apresMidiBogats", LIBELLES_FILTRE.apresMidiBogats)}
              </div>
            </details>
          </div>
        ) : null}

        {cibles.types.includes("CLUBS") ? (
          <div data-si="CLUBS" className={styles.champs}>
            {cases(
              "clubs-statuts",
              LIBELLES_FILTRE.statutCotisation,
              options(STATUTS_DOSSIER, LIBELLES_STATUT_DOSSIER),
              TOUS_SAUF_ANNULES,
            )}
          </div>
        ) : null}

        {cibles.types.includes("COMITE") ? (
          <div data-si="COMITE" className={styles.champs}>
            {cibles.selections.length === 1 ? (
              <input type="hidden" name="comite-selection" value={cibles.selections[0]} />
            ) : (
              <ChoixCapsules
                name="comite-selection"
                legende="Qui, au comité"
                requis
                options={options(cibles.selections, LIBELLES_SELECTION_COMITE)}
                defaultValue={premier(saisie, "comite-selection")}
                erreur={erreurDe(erreurs, "comite-selection")}
              />
            )}
            <div data-si="COMMISSION">
              <ListeDeroulante
                name="comite-commission"
                label="Commission"
                invite={cibles.commissions.length === 1 ? null : undefined}
                options={cibles.commissions.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
                defaultValue={premier(saisie, "comite-commission")}
                erreur={erreurDe(erreurs, "comite-commission")}
              />
            </div>
            {cibles.selections.includes("ROLE") ? (
              <div data-si="ROLE">
                <ChoixCapsules
                  name="comite-role"
                  legende="Rôle du compte"
                  options={options(ROLES_COMITE, LIBELLES_ROLE_COMITE)}
                  defaultValue={premier(saisie, "comite-role")}
                  erreur={erreurDe(erreurs, "comite-role")}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {perime && audience ? (
        <p role="status" className={styles.avis}>
          Vos choix ont changé&nbsp;: affichez de nouveau les destinataires.
        </p>
      ) : null}
      <Capsule
        type="submit"
        name="intention"
        value="apercu"
        couleur={audience && !perime ? "lilas" : "jaune"}
        disabled={attente}
      >
        {attente ? "Un instant…" : audience ? "Recalculer les destinataires" : "Voir les destinataires"}
      </Capsule>

      {audience && !perime ? (
        <section className={styles.resultat} aria-labelledby={ANCRES.apercu}>
          <input type="hidden" name="apercuDe" value={apercuDe} />
          <Titre niveau={3} id={ANCRES.apercu} tabIndex={-1}>
            Qui recevrait ce message
          </Titre>
          <Audience audience={audience} canal={canal} categorie={categorie} />
          <p>
            Le nombre est recalculé une fois le message écrit&nbsp;; il vous sera redit avant l’envoi.
          </p>
          <Capsule
            type="submit"
            name="intention"
            value="continuer"
            couleur="jaune"
            disabled={attente}
          >
            {attente ? "Un instant…" : "Écrire le message"}
          </Capsule>
        </section>
      ) : null}
      <Capsule
        type="submit"
        name="intention"
        value="aller:1"
        couleur="lilas"
        taille="s"
        icone="retour"
        disabled={attente}
      >
        Revenir au canal
      </Capsule>
    </>
  );
}
