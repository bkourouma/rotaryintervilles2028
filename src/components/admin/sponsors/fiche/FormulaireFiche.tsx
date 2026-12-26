"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";

import confirmation from "@/components/admin/ConfirmationAction.module.css";
import {
  type ActionFormulaire,
  CHAMP_RETOUR,
  ETAT_INITIAL,
  erreursHorsChamps,
} from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import styles from "./Fiche.module.css";

interface Commun {
  /** Nom du champ, identique à la clé d’erreur du moteur. */
  nom: string;
  label: string;
  aide?: string;
  initiale?: string;
  required?: boolean;
  /** Montré seulement pour ce choix, par la feuille de style : voir `Fiche.module.css`. */
  pour?: "autre" | "numeraire" | "en-nature";
}

export type ChampFiche = Commun &
  (
    | { genre?: "texte"; maxLength?: number; minLength?: number; autoComplete?: string }
    | { genre: "adresse-web"; maxLength?: number }
    | { genre: "montant" }
    | { genre: "date"; min?: string; max?: string }
    | { genre: "zone"; lignes?: number; maxLength?: number }
    | { genre: "liste"; options: readonly OptionListe[]; invite?: string | null }
    | { genre: "choix"; options: readonly OptionListe[] }
  );

export interface PropsFormulaireFiche {
  action: ActionFormulaire;
  /** Page qui affiche ce formulaire. */
  retour: string;
  /** Valeurs fixes (identifiants). */
  champs: Readonly<Record<string, string>>;
  saisies: readonly ChampFiche[];
  envoyer: string;
  /** Replie le formulaire derrière une commande, sans JavaScript aussi. */
  depliant?: {
    ancre: string;
    libelle: string;
    precision: string;
    groupe?: string;
    couleur?: "jaune" | "lilas";
  };
  /** Texte placé avant les champs. */
  children?: ReactNode;
}

const CLASSES = {
  autre: styles.pourAutre,
  numeraire: styles.pourNumeraire,
  "en-nature": styles.pourEnNature,
} as const;

function Saisie({
  champ,
  valeur,
  erreur,
}: {
  champ: ChampFiche;
  valeur: string | undefined;
  erreur: string | undefined;
}) {
  const { nom, label, aide, required, pour } = champ;
  const communs = {
    name: nom,
    aide,
    erreur,
    defaultValue: valeur,
    className: pour ? CLASSES[pour] : undefined,
  };
  switch (champ.genre) {
    case "zone":
      return (
        <ZoneTexte
          {...communs}
          label={label}
          required={required}
          rows={champ.lignes ?? 4}
          maxLength={champ.maxLength}
        />
      );
    case "liste":
      return (
        <ListeDeroulante
          {...communs}
          label={label}
          required={required}
          options={champ.options}
          invite={champ.invite}
        />
      );
    case "choix":
      return (
        <ChoixCapsules
          key={valeur}
          {...communs}
          legende={label}
          requis={required}
          options={champ.options}
        />
      );
    case "date":
      return (
        <Champ
          {...communs}
          label={label}
          required={required}
          type="date"
          min={champ.min ?? "2020-01-01"}
          max={champ.max ?? "2040-12-31"}
        />
      );
    case "montant":
      return (
        <Champ
          {...communs}
          label={label}
          required={required}
          inputMode="numeric"
          autoComplete="off"
        />
      );
    case "adresse-web":
      return (
        <Champ
          {...communs}
          label={label}
          required={required}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          maxLength={champ.maxLength}
        />
      );
    default:
      return (
        <Champ
          {...communs}
          label={label}
          required={required}
          autoComplete={champ.autoComplete ?? "off"}
          minLength={champ.minLength}
          maxLength={champ.maxLength}
        />
      );
  }
}

/**
 * Formulaire à champs préremplis, décrits en données pour venir d’un composant serveur :
 * listes, dates et choix que `FormulaireAction` ne connaît pas. Utilisable sans JavaScript.
 */
export function FormulaireFiche({
  action,
  retour,
  champs,
  saisies,
  envoyer,
  depliant,
  children,
}: PropsFormulaireFiche) {
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    depliant ? `${retour}#${depliant.ancre}` : retour,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);
  const generales = erreursHorsChamps(
    etat,
    saisies.map(({ nom }) => nom),
  );

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  const formulaire = (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {refuse ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="L’action n’a pas été faite">
          {generales.length > 0
            ? generales.map((message) => <p key={message}>{espacer(apostrophes(message))}</p>)
            : "Corrigez le champ signalé ci-dessous, puis recommencez."}
        </Bandeau>
      ) : null}
      {children}
      {saisies.map((champ) => (
        <Saisie
          key={champ.nom}
          champ={champ}
          valeur={etat.valeurs?.[champ.nom] ?? champ.initiale}
          erreur={etat.erreurs?.[champ.nom]?.map(apostrophes).join(" ")}
        />
      ))}
      <Capsule
        type="submit"
        couleur="terre"
        icone="coche"
        disabled={attente}
        className={styles.envoyer}
      >
        {attente ? "Enregistrement…" : envoyer}
      </Capsule>
    </form>
  );

  if (!depliant) return formulaire;
  return (
    <details
      name={depliant.groupe}
      open={refuse || undefined}
      onToggle={({ currentTarget }) => setOuvert(currentTarget.open)}
      className={confirmation.depliant}
    >
      <summary
        id={depliant.ancre}
        className={[
          capsule.capsule,
          capsule[depliant.couleur ?? "lilas"],
          capsule.s,
          capsule.point,
          confirmation.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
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
