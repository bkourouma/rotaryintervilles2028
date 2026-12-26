"use client";

import { Capsule } from "@/components/ui/Capsule";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import {
  CANAUX_MESSAGE,
  CATEGORIES_MESSAGE,
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_CATEGORIE_MESSAGE,
  LIBELLES_MODE_WHATSAPP,
  MODES_WHATSAPP,
} from "@/server/communication/constantes";

import { apostrophes } from "../../format";
import { INFORMATION_ENREGISTREE, PRATIQUE_SANS_ACCORD } from "./affichage";
import { erreurDe } from "./champs";
import type { EtatParcours } from "./etat";
import styles from "./Nouveau.module.css";
import { premier } from "./saisie";
import type { CanauxPossibles } from "./verification";

interface PropsEtapeCanal {
  etat: EtatParcours;
  canaux: CanauxPossibles;
  attente: boolean;
}

export function EtapeCanal({ etat, canaux, attente }: PropsEtapeCanal) {
  const { saisie, erreurs, informationSeule } = etat;
  const categories = informationSeule
    ? CATEGORIES_MESSAGE.filter((valeur) => valeur === "INFORMATION")
    : CATEGORIES_MESSAGE;
  return (
    <>
      <ChoixCapsules
        name="canal"
        legende="Envoyer par"
        requis
        options={CANAUX_MESSAGE.map((valeur) => ({
          valeur,
          libelle: LIBELLES_CANAL_MESSAGE[valeur],
        }))}
        defaultValue={premier(saisie, "canal")}
        erreur={erreurDe(erreurs, "canal")}
      />
      {canaux.courriel ? null : (
        <p data-si="EMAIL">
          Aucun compte d’envoi n’est configuré&nbsp;: vous pouvez préparer un e-mail, pas l’envoyer.
        </p>
      )}
      {canaux.whatsappAutomatique ? (
        <div data-si="WHATSAPP">
          <ChoixCapsules
            name="mode"
            legende="Envoi WhatsApp"
            options={MODES_WHATSAPP.map((valeur) => ({
              valeur,
              libelle: LIBELLES_MODE_WHATSAPP[valeur],
            }))}
            defaultValue={premier(saisie, "mode") ?? "LIEN"}
            erreur={erreurDe(erreurs, "mode")}
          />
        </div>
      ) : (
        <p data-si="WHATSAPP">
          Le site prépare un lien par personne&nbsp;; vous envoyez chaque message depuis votre
          WhatsApp.
        </p>
      )}
      <ChoixCapsules
        name="categorie"
        legende="Catégorie"
        aide={
          informationSeule
            ? undefined
            : "Un message pratique concerne une inscription ou une réunion et part à toutes les personnes visées ; un message d’information donne des nouvelles de l’événement et part seulement à qui a donné son accord."
        }
        requis
        options={categories.map((valeur) => ({
          valeur,
          libelle: apostrophes(LIBELLES_CATEGORIE_MESSAGE[valeur]),
        }))}
        defaultValue={premier(saisie, "categorie")}
        erreur={erreurDe(erreurs, "categorie")}
      />
      {informationSeule ? (
        <p className={styles.avis}>{INFORMATION_ENREGISTREE}</p>
      ) : (
        <p data-si="PRATIQUE" className={styles.avis}>
          {PRATIQUE_SANS_ACCORD}
        </p>
      )}
      <Capsule type="submit" name="intention" value="continuer" couleur="jaune" disabled={attente}>
        {attente ? "Un instant…" : "Choisir les destinataires"}
      </Capsule>
    </>
  );
}
