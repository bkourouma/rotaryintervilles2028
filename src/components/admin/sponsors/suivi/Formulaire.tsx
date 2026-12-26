"use client";

// Formulaire du suivi : champs préremplis, listes et cases, replié ou non. `FormulaireAction`
// ne sait ni préremplir ni proposer une liste.
import { type ReactNode, useActionState, useEffect, useRef } from "react";

import confirmation from "@/components/admin/ConfirmationAction.module.css";
import {
  type ActionFormulaire,
  CHAMP_RETOUR,
  ETAT_INITIAL,
  type EtatFormulaire,
  erreursHorsChamps,
} from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import { MessageChamp } from "@/components/ui/MessageChamp";
import { espacer } from "@/components/ui/Texte.typo";
import { ZoneTexte } from "@/components/ui/ZoneTexte";

import styles from "./suivi.module.css";

interface Commun {
  nom: string;
  label: string;
  aide?: string;
  required?: boolean;
}

export type SaisieSuivi = Commun &
  (
    | {
        genre?: "texte";
        type?: "text" | "date" | "email" | "tel";
        initiale?: string;
        maxLength?: number;
        max?: string;
      }
    | { genre: "zone"; initiale?: string; maxLength?: number; lignes?: number }
    | {
        genre: "liste";
        initiale?: string;
        options: readonly OptionListe[];
        /** Libellé du choix vide ; `null` : pas de choix vide. */
        invite?: string | null;
      }
    | { genre: "case"; initiale?: boolean }
    | { genre: "cases"; options: readonly string[] }
  );

interface Props {
  action: ActionFormulaire;
  retour: string;
  /** Unique dans la page, sans donnée personnelle. */
  ancre: string;
  champs: Readonly<Record<string, string>>;
  saisies?: readonly SaisieSuivi[];
  envoyer: string;
  /** Replie le formulaire derrière une commande ; à poser dans une rangée flex. */
  depliant?: { libelle: string; precision: string };
  children?: ReactNode;
}

function Saisie({ saisie, etat }: { saisie: SaisieSuivi; etat: EtatFormulaire }) {
  const { nom, label, aide, required } = saisie;
  const erreur = etat.erreurs?.[nom]?.map(apostrophes).join(" ");
  const communs = { name: nom, label, aide, erreur, required };
  const saisi = etat.valeurs?.[nom];

  switch (saisie.genre) {
    case "zone":
      return (
        <ZoneTexte
          {...communs}
          rows={saisie.lignes ?? 3}
          maxLength={saisie.maxLength}
          defaultValue={saisi ?? saisie.initiale}
        />
      );
    case "liste":
      return (
        <ListeDeroulante
          {...communs}
          options={saisie.options}
          invite={saisie.invite}
          defaultValue={saisi ?? saisie.initiale ?? ""}
        />
      );
    case "case": {
      // Après un refus, `listes` dit ce qui était coché.
      const coche = etat.listes?.[nom] ? etat.listes[nom].length > 0 : saisie.initiale;
      return (
        <label className={styles.case}>
          <input key={String(coche)} type="checkbox" name={nom} defaultChecked={coche} />
          <span>{label}</span>
        </label>
      );
    }
    case "cases": {
      const coches = etat.listes?.[nom] ?? [];
      return (
        <fieldset className={styles.cases}>
          <legend>{label}</legend>
          {aide ? <MessageChamp>{aide}</MessageChamp> : null}
          {saisie.options.map((option) => (
            <label key={option} className={styles.case}>
              <input
                type="checkbox"
                name={nom}
                value={option}
                defaultChecked={coches.includes(option)}
              />
              <span>{espacer(apostrophes(option))}</span>
            </label>
          ))}
          {erreur ? <MessageChamp type="erreur">{erreur}</MessageChamp> : null}
        </fieldset>
      );
    }
    default:
      return (
        <Champ
          {...communs}
          type={saisie.type}
          maxLength={saisie.maxLength}
          max={saisie.max}
          autoComplete="off"
          defaultValue={saisi ?? saisie.initiale}
        />
      );
  }
}

export function Formulaire({
  action,
  retour,
  ancre,
  champs,
  saisies = [],
  envoyer,
  depliant,
  children,
}: Props) {
  // Sans JavaScript, l’adresse ramène à ce formulaire précis, avec son message.
  const [etat, soumettre, attente] = useActionState(action, ETAT_INITIAL, `${retour}#${ancre}`);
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
      id={depliant ? undefined : ancre}
      className={styles.formulaire}
      aria-busy={attente || undefined}
    >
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
      {saisies.map((saisie) => (
        <Saisie key={saisie.nom} saisie={saisie} etat={etat} />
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
    <details open={refuse || undefined} className={confirmation.depliant}>
      <summary
        id={ancre}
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
