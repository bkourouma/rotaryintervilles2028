"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule, type CouleurCapsule, type IconeCapsule } from "@/components/ui/Capsule";
import { Champ, type PropsChamp } from "@/components/ui/Champ";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import {
  type ActionFormulaire,
  CHAMP_RETOUR,
  ETAT_INITIAL,
  type EtatFormulaire,
  erreursHorsChamps,
} from "./etatFormulaire";
import styles from "./FormulaireAction.module.css";
import { neutraliser } from "./format";

/** Champ à saisir, décrit en données pour pouvoir venir d’un composant serveur. */
export interface Saisie extends Pick<
  PropsChamp,
  "type" | "autoComplete" | "inputMode" | "maxLength" | "minLength" | "required"
> {
  nom: string;
  label: string;
  aide?: string;
  /** Hauteur en lignes : le champ devient une zone de texte. */
  lignes?: number;
}

export interface PropsFormulaireAction {
  /** Action « use server » qui finit par `conclure`. */
  action: ActionFormulaire;
  /** Page où revenir et annoncer le résultat : celle qui affiche ce formulaire. */
  retour: string;
  /** Valeurs fixes envoyées avec le formulaire (identifiant, référence). */
  champs?: Readonly<Record<string, string>>;
  saisies?: readonly Saisie[];
  envoyer: string;
  enCours: string;
  couleur?: CouleurCapsule;
  icone?: IconeCapsule;
  /** Texte placé avant les champs. */
  children?: ReactNode;
}

interface PropsCorps extends Omit<PropsFormulaireAction, "action"> {
  etat: EtatFormulaire;
  soumettre: (formulaire: FormData) => void;
  attente: boolean;
}

/** Formulaire et ses états, sans l’état lui-même : voir `FormulaireAction`. */
export function CorpsFormulaire({
  etat,
  soumettre,
  attente,
  retour,
  champs = {},
  saisies = [],
  envoyer,
  enCours,
  couleur = "terre",
  icone = "coche",
  children,
}: PropsCorps) {
  const bandeau = useRef<HTMLDivElement>(null);
  const generales = erreursHorsChamps(
    etat,
    saisies.map(({ nom }) => nom),
  );

  // Chaque réponse est un nouvel objet : un second refus identique reprend le focus.
  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  return (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="L’action n’a pas été faite">
          {generales.length > 0 ? (
            <>
              {generales.map((message) => (
                <p key={message}>{espacer(neutraliser(message))}</p>
              ))}
              {/* Lien simple : la page est relue en entier, avec l’état du moment. */}
              <a href={retour} className={styles.actualiser}>
                Actualiser la page
              </a>
            </>
          ) : (
            "Corrigez le champ signalé ci-dessous, puis recommencez."
          )}
        </Bandeau>
      ) : null}
      {children}
      {saisies.map(({ nom, label, aide, lignes, type, ...attributs }) => {
        const message = etat.erreurs?.[nom]?.map(neutraliser).join(" ");
        const communs = {
          name: nom,
          label,
          aide,
          erreur: message,
          defaultValue: etat.valeurs?.[nom],
          ...attributs,
        };
        return lignes ? (
          <ZoneTexte key={nom} {...communs} rows={lignes} />
        ) : (
          <Champ key={nom} {...communs} type={type} />
        );
      })}
      <Capsule
        type="submit"
        couleur={couleur}
        icone={icone}
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? enCours : envoyer}
      </Capsule>
    </form>
  );
}

/** Formulaire d’action toujours visible (créer un compte, changer un mot de passe…). */
export function FormulaireAction({ action, ...reste }: PropsFormulaireAction) {
  const [etat, soumettre, attente] = useActionState(action, ETAT_INITIAL, reste.retour);
  return <CorpsFormulaire {...reste} etat={etat} soumettre={soumettre} attente={attente} />;
}
