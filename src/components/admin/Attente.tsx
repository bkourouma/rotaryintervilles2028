"use client";

import { useLinkStatus } from "next/link";
import { useEffect } from "react";

import styles from "./Attente.module.css";

const ID_ANNONCE = "annonce-attente";

/**
 * Zone d’annonce unique, présente dès le premier rendu : une région créée au moment du
 * message n’est pas toujours lue. Vide, elle ne se voit pas.
 */
export function AnnonceAttente() {
  return <p id={ID_ANNONCE} className={styles.annonce} role="status" />;
}

/**
 * À placer dans un `Link` : marque le lien touché tant que la page demandée n’est pas là,
 * et remplit la zone d’annonce. Remplace un `loading.tsx`, illisible sans JavaScript.
 */
export function Attente() {
  const { pending } = useLinkStatus();

  useEffect(() => {
    const annonce = document.getElementById(ID_ANNONCE);
    if (!pending || !annonce) return;
    annonce.textContent = "Chargement…";
    return () => {
      annonce.textContent = "";
    };
  }, [pending]);

  return <span className={styles.repere} data-attente={pending || undefined} aria-hidden="true" />;
}
