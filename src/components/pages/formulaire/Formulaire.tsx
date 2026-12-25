"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";

import { ETAT_INITIAL, type EtatFormulaire } from "./etat";
import styles from "./Formulaire.module.css";

const ECHEC_RESEAU =
  "L’envoi n’a pas abouti. Vérifiez votre connexion, puis réessayez : vos réponses sont conservées.";

const sansAbonnement = () => () => {};

/** Ce qu’un champ reçoit du moteur. */
export interface ProprietesChamp {
  id: string;
  name: string;
  defaultValue: string;
  erreur?: string;
}

export interface PropsFormulaire {
  action: (etat: EtatFormulaire, donnees: FormData) => Promise<EtatFormulaire>;
  /** Préfixe des identifiants de champ. */
  prefixe: string;
  /** Page et ancre où revenir après un envoi sans JavaScript. */
  chemin: `/${string}`;
  ancre: string;
  /** Libellés des champs, dans l’ordre du formulaire, pour le résumé des erreurs. */
  libelles: Readonly<Record<string, string>>;
  titreErreur: string;
  succes: { titre: string; texte: string; autre: string };
  libelleEnvoi: string;
  children: (champ: (name: string) => ProprietesChamp) => ReactNode;
}

/** Formulaire public : utilisable sans JavaScript, enrichi avec. */
export function Formulaire(props: PropsFormulaire) {
  // « En écrire un autre » : repartir d’un formulaire neuf.
  const [tour, setTour] = useState(0);
  return <Envoi key={tour} {...props} neuf={tour > 0} recommencer={() => setTour(tour + 1)} />;
}

function Envoi({
  action,
  prefixe,
  chemin,
  ancre,
  libelles,
  titreErreur,
  succes,
  libelleEnvoi,
  children,
  neuf,
  recommencer,
}: PropsFormulaire & { neuf: boolean; recommencer: () => void }) {
  const hydrate = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  // Une coupure réseau ne doit pas faire perdre la saisie. Ce filet n’est posé qu’après
  // l’hydratation : le rendu serveur garde l’action serveur, donc l’envoi sans JavaScript.
  const avecFilet = async (
    precedent: EtatFormulaire,
    donnees: FormData,
  ): Promise<EtatFormulaire> => {
    try {
      return await action(precedent, donnees);
    } catch {
      const valeurs: Record<string, string> = {};
      donnees.forEach((valeur, cle) => {
        if (typeof valeur === "string") valeurs[cle] = valeur;
      });
      return {
        statut: "erreur",
        erreurs: { _global: [ECHEC_RESEAU] },
        valeurs,
        essai: precedent.essai + 1,
      };
    }
  };

  const [etat, envoyer, enCours] = useActionState(
    hydrate ? avecFilet : action,
    ETAT_INITIAL,
    `${chemin}#${ancre}`,
  );
  const formulaire = useRef<HTMLFormElement>(null);
  const message = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (etat.essai === 0) {
      if (neuf) formulaire.current?.querySelector<HTMLElement>("input, textarea")?.focus();
      return;
    }
    const invalide = formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const cible = invalide?.matches("fieldset") ? invalide.querySelector("input") : invalide;
    (cible ?? message.current)?.focus();
  }, [etat, neuf]);

  if (etat.statut === "succes") {
    return (
      <div className={styles.suite}>
        <Bandeau type="succes" titre={succes.titre} ref={message} tabIndex={-1}>
          {succes.texte}
        </Bandeau>
        <Capsule
          href={`${chemin}?nouveau=1#${ancre}`}
          couleur="eau"
          className={styles.autre}
          onClick={(evenement) => {
            evenement.preventDefault();
            recommencer();
          }}
        >
          {succes.autre}
        </Capsule>
      </div>
    );
  }

  const champ = (name: string): ProprietesChamp => ({
    id: `${prefixe}-${name}`,
    name,
    defaultValue: etat.valeurs[name] ?? "",
    erreur: etat.erreurs[name]?.join(" "),
  });
  const fautifs = Object.keys(libelles).filter((name) => etat.erreurs[name]);

  return (
    <form ref={formulaire} action={envoyer} noValidate={hydrate} className={styles.formulaire}>
      {etat.statut === "erreur" ? (
        <Bandeau
          key={`erreur-${etat.essai}`}
          type="erreur"
          titre={titreErreur}
          ref={message}
          tabIndex={-1}
        >
          {etat.erreurs._global ? <p>{espacer(etat.erreurs._global.join(" "))}</p> : null}
          {fautifs.length > 0 ? (
            <>
              <p>{espacer(fautifs.length > 1 ? "Champs à corriger :" : "Champ à corriger :")}</p>
              <ul role="list" className={styles.fautifs}>
                {fautifs.map((name) => (
                  <li key={name}>
                    <a href={`#${prefixe}-${name}`}>{libelles[name]}</a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Bandeau>
      ) : null}

      {/* La clé remonte les champs avec les valeurs renvoyées par le serveur : la
          réinitialisation faite par React 19 après l’action ne les efface pas. */}
      <div key={`champs-${etat.essai}`} className={styles.champs}>
        {children(champ)}
      </div>

      {/* Pot de miel : invisible, hors tabulation et hors lecteurs d’écran. */}
      <div className={styles.piege} aria-hidden="true">
        <label>
          Laissez ce champ vide
          <input type="text" name="siteWeb" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className={styles.fin}>
        <Capsule type="submit" taille="l" disabled={enCours}>
          {enCours ? "Envoi en cours…" : libelleEnvoi}
        </Capsule>
        <p className="lecteur-seul" role="status">
          {enCours ? "Envoi en cours, veuillez patienter." : ""}
        </p>
        <p className={styles.mention}>
          Ces informations sont destinées au comité d’organisation.{" "}
          <Link href="/confidentialite">Lire la politique de confidentialité</Link>
        </p>
      </div>
    </form>
  );
}
