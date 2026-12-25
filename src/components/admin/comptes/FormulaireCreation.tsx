"use client";

import { useActionState, useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { espacer } from "@/components/ui/Texte.typo";
import {
  LONGUEUR_MAX_MOT_DE_PASSE,
  LONGUEUR_MIN_MOT_DE_PASSE,
} from "@/server/validation/comptes";
import { LIBELLES_ROLE_COMITE, ROLES_COMITE } from "@/server/validation/constantes";

import { CHAMP_RETOUR, ETAT_INITIAL, erreursHorsChamps } from "../etatFormulaire";
import { apostrophes } from "../format";
import styles from "./FormulaireCreation.module.css";
import { soumettreCreation } from "./soumissions";

/** Création d’un compte : `FormulaireAction` ne sait pas proposer un choix de rôle. */
export function FormulaireCreation({ retour }: { retour: string }) {
  const [etat, soumettre, attente] = useActionState(
    soumettreCreation,
    ETAT_INITIAL,
    `${retour}#nouveau`,
  );
  const bandeau = useRef<HTMLDivElement>(null);
  const generales = erreursHorsChamps(etat, ["nom", "email", "role", "motDePasse"]);
  const erreur = (champ: string) => etat.erreurs?.[champ]?.map(apostrophes).join(" ");

  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  return (
    <form action={soumettre} className={styles.formulaire} aria-busy={attente || undefined}>
      <input type="hidden" name={CHAMP_RETOUR} value={retour} />
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Le compte n’a pas été créé">
          {generales.length > 0
            ? generales.map((message) => <p key={message}>{espacer(apostrophes(message))}</p>)
            : "Corrigez le champ signalé ci-dessous. Le mot de passe est à saisir de nouveau."}
        </Bandeau>
      ) : null}
      <Champ
        label="Nom"
        name="nom"
        autoComplete="off"
        maxLength={100}
        required
        defaultValue={etat.valeurs?.nom}
        erreur={erreur("nom")}
      />
      <Champ
        label="Adresse e-mail"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        defaultValue={etat.valeurs?.email}
        erreur={erreur("email")}
      />
      <ChoixCapsules
        // La remise à zéro du formulaire ne suit pas un nouveau choix par défaut.
        key={etat.valeurs?.role ?? "MEMBRE"}
        legende="Rôle"
        name="role"
        requis
        defaultValue={[etat.valeurs?.role ?? "MEMBRE"]}
        options={ROLES_COMITE.map((role) => ({
          valeur: role,
          libelle: LIBELLES_ROLE_COMITE[role],
        }))}
        erreur={erreur("role")}
      />
      <Champ
        label="Mot de passe initial"
        name="motDePasse"
        type="password"
        autoComplete="new-password"
        minLength={LONGUEUR_MIN_MOT_DE_PASSE}
        maxLength={LONGUEUR_MAX_MOT_DE_PASSE}
        required
        aide={`${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins. Notez-le avant de créer le compte : il ne sera plus affiché.`}
        erreur={erreur("motDePasse")}
      />
      <Capsule type="submit" couleur="terre" className={styles.envoyer} disabled={attente}>
        {attente ? "Création…" : "Créer le compte"}
      </Capsule>
    </form>
  );
}
