"use client";

import { useEffect } from "react";

/** À l’arrivée d’une page extérieure au parcours, donne le focus à son titre (`tabIndex={-1}`). */
export function FocusTitre() {
  useEffect(() => {
    // La personne a déjà touché un champ ou un bouton : on ne le lui prend pas.
    const actif = document.activeElement;
    if (actif && actif !== document.body && actif.tagName !== "MAIN") return;
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, []);
  return null;
}
