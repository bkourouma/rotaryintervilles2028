"use client";

import { useActionState, useEffect, useRef } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { espacer } from "@/components/ui/Texte.typo";

import { ETAT_INITIAL, erreursHorsChamps } from "../etatFormulaire";
import { apostrophes } from "../format";
import { CONNEXION } from "../url";
import styles from "./FormulaireConnexion.module.css";
import { soumettreConnexion } from "./soumissions";

export function FormulaireConnexion({ expiree }: { expiree: boolean }) {
  const [etat, soumettre, attente] = useActionState(soumettreConnexion, ETAT_INITIAL, CONNEXION);
  const bandeau = useRef<HTMLDivElement>(null);
  const generales = erreursHorsChamps(etat, ["email", "motDePasse"]);
  const bloque = generales.some((message) => message.startsWith("Trop de tentatives"));
  const erreur = (champ: string) => etat.erreurs?.[champ]?.map(apostrophes).join(" ");

  // Chaque réponse est un nouvel objet : un second refus identique reprend le focus.
  useEffect(() => {
    if (etat.erreurs) bandeau.current?.focus();
  }, [etat]);

  return (
    <div className={styles.bloc}>
      {etat.erreurs ? (
        <Bandeau ref={bandeau} tabIndex={-1} type="erreur" titre="Connexion impossible">
          {generales.length > 0
            ? generales.map((message) => <p key={message}>{espacer(apostrophes(message))}</p>)
            : "Corrigez le champ signalé ci-dessous."}
          {bloque ? <p>Inutile de réessayer avant la fin de ce délai.</p> : null}
        </Bandeau>
      ) : expiree ? (
        <Bandeau titre="Votre session a expiré, reconnectez-vous" />
      ) : null}

      <form
        action={soumettre}
        className={styles.formulaire}
        aria-label="Connexion"
        aria-busy={attente || undefined}
      >
        <Champ
          label="Adresse e-mail"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={etat.valeurs?.email}
          erreur={erreur("email")}
        />
        <Champ
          label="Mot de passe"
          name="motDePasse"
          type="password"
          autoComplete="current-password"
          required
          erreur={erreur("motDePasse")}
        />
        <Capsule type="submit" couleur="terre" className={styles.envoyer} disabled={attente}>
          {attente ? "Connexion…" : "Se connecter"}
        </Capsule>
      </form>
    </div>
  );
}
