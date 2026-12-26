"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { apostrophes } from "@/components/admin/format";
import {
  type ActionFormulaire,
  CHAMP_RETOUR,
  ETAT_INITIAL,
  erreursHorsChamps,
} from "@/components/admin/etatFormulaire";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { espacer } from "@/components/ui/Texte.typo";

import styles from "./FormulaireChamps.module.css";

interface ChampSaisi {
  /** Nom du champ, identique à la clé d’erreur du moteur. */
  nom: string;
  label: string;
  aide?: string;
  /** Valeur enregistrée, à modifier. */
  initiale?: string;
  inputMode?: "numeric";
  maxLength?: number;
  required?: boolean;
}

interface PropsFormulaireChamps {
  action: ActionFormulaire;
  retour: string;
  champs?: Readonly<Record<string, string>>;
  saisies: readonly ChampSaisi[];
  envoyer: string;
  /** Replie le formulaire derrière une commande, sans JavaScript aussi. */
  depliant?: { ancre: string; libelle: string; precision: string };
}

/** Comme `FormulaireAction`, avec des champs préremplis : pour modifier ce qui existe. */
export function FormulaireChamps({
  action,
  retour,
  champs = {},
  saisies,
  envoyer,
  depliant,
}: PropsFormulaireChamps) {
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    depliant ? `${retour}#${depliant.ancre}` : retour,
  );
  const [ouvert, setOuvert] = useState(false);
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
      {saisies.map(({ nom, initiale, ...saisie }) => (
        <Champ
          key={nom}
          name={nom}
          {...saisie}
          autoComplete="off"
          defaultValue={etat.valeurs?.[nom] ?? initiale}
          erreur={etat.erreurs?.[nom]?.map(apostrophes).join(" ")}
        />
      ))}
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
    <details
      open={refuse || ouvert}
      onToggle={(evenement) => setOuvert(evenement.currentTarget.open)}
      className={styles.depliant}
    >
      {/* Ouvre un panneau sur place : pastille point, comme `ConfirmationAction`. */}
      <summary
        id={depliant.ancre}
        className={[
          capsule.capsule,
          capsule.lilas,
          capsule.s,
          capsule.point,
          styles.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          {depliant.libelle}
          <span className="lecteur-seul"> {depliant.precision}</span>
        </span>
        <Pastille icone="point" />
      </summary>
      {formulaire}
    </details>
  );
}
