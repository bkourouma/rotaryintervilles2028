"use client";

import { useEffect, useRef, type FormEvent } from "react";

import { BarreActions } from "@/components/inscription/commun/BarreActions";
import { focaliserPremiereErreur, messageErreur } from "@/components/inscription/commun/champs";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import type { Erreurs } from "@/server/types";

import { lireRecherche, type Identifiants } from "./logique";
import styles from "./Suivi.module.css";

/** Référence et e-mail. `method="post"` : jamais d’adresse e-mail dans l’URL. */
export function Recherche({
  referenceInitiale = "",
  emailInitial = "",
  erreurs,
  enCours,
  libelle,
  onErreurs,
  onRecherche,
}: {
  referenceInitiale?: string;
  emailInitial?: string;
  erreurs: Erreurs;
  enCours: boolean;
  libelle: string;
  onErreurs: (erreurs: Erreurs) => void;
  onRecherche: (identifiants: Identifiants) => void;
}) {
  const formulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    focaliserPremiereErreur(formulaire.current);
  }, [erreurs]);

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (enCours) return;
    const champs = new FormData(evenement.currentTarget);
    const lu = lireRecherche({
      reference: champs.get("reference"),
      email: champs.get("email"),
    });
    if ("erreurs" in lu) onErreurs(lu.erreurs);
    else onRecherche(lu.donnees);
  }

  return (
    <form
      ref={formulaire}
      method="post"
      className={styles.pile}
      onSubmit={envoyer}
      noValidate
      aria-busy={enCours}
    >
      <ErreurGenerale erreurs={erreurs} />
      <Champ
        label="Référence"
        name="reference"
        aria-required
        aide="Elle commence par DAL- ou CLB-."
        defaultValue={referenceInitiale}
        erreur={messageErreur(erreurs, "reference")}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="next"
        maxLength={20}
      />
      <Champ
        label="Adresse e-mail"
        name="email"
        type="email"
        aria-required
        aide="Celle du payeur, ou du contact du club."
        defaultValue={emailInitial}
        erreur={messageErreur(erreurs, "email")}
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        inputMode="email"
        enterKeyHint="search"
      />
      <p role="status" className="lecteur-seul">
        {enCours ? "Recherche de l’inscription…" : ""}
      </p>
      <BarreActions>
        <Capsule type="submit" className={styles.action} aria-disabled={enCours}>
          {enCours ? "Un instant…" : libelle}
        </Capsule>
      </BarreActions>
    </form>
  );
}
