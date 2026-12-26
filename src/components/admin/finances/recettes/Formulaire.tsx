"use client";

// Champs préremplis et listes, replié ou non : `FormulaireAction` ne sait faire ni l’un ni l’autre.
import { useActionState, useEffect, useRef } from "react";

import confirmation from "@/components/admin/ConfirmationAction.module.css";
import {
  type ActionFormulaire,
  CHAMP_RETOUR,
  ETAT_INITIAL,
  erreursHorsChamps,
} from "@/components/admin/etatFormulaire";
import styles from "@/components/admin/FormulaireAction.module.css";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { espacer } from "@/components/ui/Texte.typo";

export interface SaisieChamp {
  /** Nom du champ, identique à la clé d’erreur du moteur. */
  nom: string;
  label: string;
  aide?: string;
  initiale?: string;
  required?: boolean;
  type?: "text" | "date";
  inputMode?: "numeric";
  max?: string;
  /** Présentes : le champ est une liste. */
  options?: readonly { valeur: string; libelle: string }[];
  /** Libellé du choix vide d’une liste. */
  invite?: string;
}

interface Props {
  action: ActionFormulaire;
  retour: string;
  champs?: Readonly<Record<string, string>>;
  saisies: readonly SaisieChamp[];
  envoyer: string;
  /** Replie le formulaire derrière une commande ; `ancre` unique dans la page. */
  depliant?: { ancre: string; libelle: string; precision: string };
}

export function Formulaire({
  action,
  retour,
  champs = {},
  saisies,
  envoyer,
  depliant,
}: Props) {
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    depliant ? `${retour}#${depliant.ancre}` : retour,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  const refuse = etat.erreurs !== undefined;
  const generales = erreursHorsChamps(
    etat,
    saisies.map(({ nom }) => nom),
  );

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  const formulaire = (
    <form
      action={soumettre}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {refuse ? (
        <Bandeau
          ref={bandeau}
          tabIndex={-1}
          type="erreur"
          titre="L’action n’a pas été faite"
        >
          {generales.length > 0
            ? generales.map((message) => (
                <p key={message}>{espacer(apostrophes(message))}</p>
              ))
            : "Corrigez le champ signalé ci-dessous, puis recommencez."}
        </Bandeau>
      ) : null}
      {saisies.map(({ nom, initiale, options, invite, ...reste }) => {
        const communs = {
          name: nom,
          erreur: etat.erreurs?.[nom]?.map(apostrophes).join(" "),
          defaultValue: etat.valeurs?.[nom] ?? initiale ?? "",
        };
        return options ? (
          <ListeDeroulante
            key={nom}
            {...communs}
            label={reste.label}
            aide={reste.aide}
            required={reste.required}
            options={options}
            invite={invite}
          />
        ) : (
          <Champ key={nom} {...communs} {...reste} autoComplete="off" />
        );
      })}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Enregistrement" : envoyer}
      </Capsule>
    </form>
  );

  if (!depliant) return formulaire;
  return (
    <details open={refuse || undefined} className={confirmation.depliant}>
      <summary
        id={depliant.ancre}
        className={`${capsule.capsule} ${capsule.lilas} ${capsule.s} ${capsule.point} ${confirmation.commande}`}
      >
        <span className={capsule.libelle}>
          {depliant.libelle}
          <span className="lecteur-seul"> {depliant.precision}</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={confirmation.panneau}>{formulaire}</div>
    </details>
  );
}
