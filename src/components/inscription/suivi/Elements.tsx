"use client";

import { useState } from "react";

import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import type { Erreurs } from "@/server/types";
import { LIBELLES_STATUT_DOSSIER, type StatutDossier } from "@/server/validation/constantes";

import { type Situation } from "./logique";
import styles from "./Suivi.module.css";

const LIBELLES_ERREUR: Partial<Record<Situation, string>> = {
  echec: "Paiement non abouti",
  refuse: "Versement non validé",
};

/** Le statut en clair, avec la suite à donner. */
export function Statut({
  statut,
  etat,
  suite,
  motif,
}: {
  statut: StatutDossier;
  etat: Situation;
  suite: string;
  motif: string | null;
}) {
  return (
    <Bandeau
      type={etat === "paye" ? "succes" : LIBELLES_ERREUR[etat] ? "erreur" : "information"}
      titre={LIBELLES_STATUT_DOSSIER[statut]}
      libelleType={LIBELLES_ERREUR[etat] ?? "Statut"}
    >
      {motif ? <p>{`Motif : ${motif}`}</p> : null}
      <p>{suite}</p>
    </Bandeau>
  );
}

/** Relit le statut et annonce le résultat ; l’ancien reste affiché en cas d’échec. */
export function Actualiser({
  erreurs,
  enCours,
  onActualiser,
}: {
  erreurs: Erreurs;
  enCours: boolean;
  onActualiser: () => Promise<StatutDossier | null>;
}) {
  const [annonce, setAnnonce] = useState("");

  async function actualiser() {
    if (enCours) return;
    setAnnonce("");
    const statut = await onActualiser();
    if (statut) setAnnonce(`Statut à jour : ${LIBELLES_STATUT_DOSSIER[statut]}.`);
  }

  return (
    <div className={styles.pile}>
      <ErreurGenerale erreurs={erreurs} />
      <div className={styles.liens}>
        <Capsule
          couleur="lilas"
          className={styles.action}
          onClick={actualiser}
          aria-disabled={enCours}
        >
          {enCours ? "Un instant…" : "Actualiser le statut"}
        </Capsule>
      </div>
      <Texte as="p" taille="s" role="status">
        {annonce}
      </Texte>
    </div>
  );
}
