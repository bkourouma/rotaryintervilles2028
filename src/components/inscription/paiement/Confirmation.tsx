"use client";

import { useEffect, useRef } from "react";

import { insecable } from "@/components/inscription/commun/insecable";
import { DESSINS, type Scene } from "@/components/inscription/parcours/Decor";
import { Capsule } from "@/components/ui/Capsule";
import { Lobe, type CouleurLobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { inclusionsCommunes } from "@/content/formules";
import { formatFCFA } from "@/lib/format";

import styles from "./Confirmation.module.css";
import { textesConfirmation, type Genre, type StatutConfirme } from "./logique";

export interface PropsConfirmation {
  genre: Genre;
  reference: string;
  montantFcfa?: number;
  statut: StatutConfirme;
}

/** La terre et l’antilope disent « c’est fait » ; le lilas, qu’il reste quelque chose. */
const SCENES: Record<StatutConfirme, { couleur: CouleurLobe; scene: Scene }> = {
  PAYE: { couleur: "terre", scene: "antilope" },
  PAIEMENT_A_VERIFIER: { couleur: "lilas", scene: "roche" },
  ANNULE: { couleur: "lilas", scene: "singe" },
};

/** Écran de fin : ce qui est fait, ce qui reste, quoi garder. */
export function Confirmation({ genre, reference, montantFcfa, statut }: PropsConfirmation) {
  const bloc = useRef<HTMLElement>(null);
  const { titre, fait, reste } = textesConfirmation(genre, statut);
  const { couleur, scene } = SCENES[statut];
  const Dessin = DESSINS[scene];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    // `Titre` ne déclare pas `ref` : on atteint le titre par la section.
    bloc.current?.querySelector<HTMLElement>("[data-titre]")?.focus({ preventScroll: true });
  }, [statut]);

  return (
    <section ref={bloc} className={styles.confirmation}>
      <Lobe as="div" couleur={couleur} className={styles.terre}>
        <div
          className={`${styles.dessin} ${styles[scene]} ${statut === "PAYE" ? styles.arrivee : ""}`}
          aria-hidden="true"
        >
          <Dessin />
        </div>
        <Titre niveau={1} tabIndex={-1} data-titre className={styles.titre}>
          {titre}
        </Titre>
        <Texte taille="l" serre>
          {fait}
        </Texte>
        <Texte>{reste}</Texte>

        {/* Une lagune dans la terre : ce qu’il faut garder. */}
        <Lobe as="div" forme="ile" rive="B" couleur="eau" className={styles.lagune}>
          <dl className={styles.garder}>
            <div>
              <dt>Référence à conserver</dt>
              <dd className={styles.code}>{reference}</dd>
            </div>
            {montantFcfa === undefined ? null : (
              <div>
                <dt>{statut === "PAYE" ? "Montant payé" : "Montant"}</dt>
                <dd className={styles.somme}>{typographier(formatFCFA(montantFcfa))}</dd>
              </div>
            )}
          </dl>
        </Lobe>
        <Texte taille="s">
          Notez cette référence ou faites une capture d’écran. Avec l’adresse e-mail utilisée, elle
          permet de retrouver l’inscription.
        </Texte>
      </Lobe>

      <Lobe as="div" couleur="eau" rive="C" className={styles.eau}>
        {genre === "dossier" && statut !== "ANNULE" ? (
          <>
            <Titre niveau={2} taille="s">
              Pour chaque participant
            </Titre>
            <ul className={styles.inclusions}>
              {inclusionsCommunes.map((inclusion) => (
                <li key={inclusion}>{insecable(inclusion)}</li>
              ))}
            </ul>
          </>
        ) : null}

        <div className={styles.liens}>
          <Capsule href="/inscription/suivi" className={styles.action}>
            Suivre mon inscription
          </Capsule>
          <Capsule href="/" couleur="lilas" icone="retour">
            Retour à l’accueil
          </Capsule>
        </div>
      </Lobe>
    </section>
  );
}
