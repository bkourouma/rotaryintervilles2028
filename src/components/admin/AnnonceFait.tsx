"use client";

import { useEffect, useRef, useState } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { espacer } from "@/components/ui/Texte.typo";

import styles from "./AnnonceFait.module.css";
import type { Fait } from "./faits";
import { LienReference } from "./Valeurs";

// « Retour » réaffiche la page gardée par le navigateur, bandeau compris : une annonce quittée
// pour une autre adresse ne revient pas. Un simple remontage après l’action ne compte pas.
const dejaLues = new Set<string>();
const adresseCourante = () => window.location.pathname + window.location.search;

interface PropsAnnonceFait {
  /** Propre à cette annonce : la même action refaite en produit une autre. */
  cle: string;
  fait: Fait;
  reference?: string;
}

/**
 * Un formulaire envoyé rend l’annonce précédente caduque : elle se retire, pour ne pas rester à
 * côté du refus de l’action suivante. Rend de quoi cesser l’écoute.
 */
export function ecouterEnvois(cible: EventTarget, retirer: () => void): () => void {
  const capture = { capture: true };
  cible.addEventListener("submit", retirer, capture);
  return () => cible.removeEventListener("submit", retirer, capture);
}

/** Bandeau de résultat : prend le focus à son arrivée et ne revient pas une fois la page quittée. */
export function AnnonceFait({ cle, fait, reference }: PropsAnnonceFait) {
  const bandeau = useRef<HTMLDivElement>(null);
  const [nouvelle] = useState(() => !dejaLues.has(cle));
  const [retiree, setRetiree] = useState<string | null>(null);

  useEffect(
    () =>
      ecouterEnvois(document, () => {
        setRetiree(cle);
        dejaLues.add(cle);
      }),
    [cle],
  );

  useEffect(() => {
    bandeau.current?.focus();
    const adresse = adresseCourante();
    return () => {
      if (adresseCourante() !== adresse) dejaLues.add(cle);
    };
  }, [cle]);

  if (!nouvelle || retiree === cle) return null;
  return (
    <Bandeau
      ref={bandeau}
      tabIndex={-1}
      type={fait.type}
      titre={fait.titre}
      className={styles.annonce}
    >
      {reference ? (
        <>
          <LienReference reference={reference} />
          {". "}
        </>
      ) : null}
      {espacer(fait.detail)}
    </Bandeau>
  );
}
