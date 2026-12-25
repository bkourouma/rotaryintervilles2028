"use client";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";

import styles from "./EcranErreur.module.css";
import { ACCUEIL_COMITE } from "./url";

/** Écran d’erreur de l’espace. Sans `reessayer`, le bouton recharge la page. */
export function EcranErreur({ reessayer }: { reessayer?: () => void }) {
  return (
    <div className={styles.ecran}>
      <Titre niveau={1}>Cette page n’a pas pu s’afficher</Titre>
      <Bandeau type="erreur" titre="Lecture interrompue">
        Réessayez dans un instant. Si le problème continue, prévenez l’administrateur du site.
      </Bandeau>
      <div className={styles.actions}>
        <Capsule onClick={reessayer ?? (() => window.location.reload())}>Réessayer</Capsule>
        <Capsule href={ACCUEIL_COMITE} couleur="lilas" icone="retour">
          Tableau de bord
        </Capsule>
      </div>
    </div>
  );
}
