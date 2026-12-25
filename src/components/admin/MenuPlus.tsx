"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { ID_CONTENU } from "@/components/site/LienEvitement";

import { etatCourant } from "./navigation.courant";

interface PropsMenuPlus {
  /** Adresses du panneau, pour marquer l’onglet quand l’une d’elles est ouverte. */
  hrefs: readonly string[];
  className?: string;
  onglet: ReactNode;
  children: ReactNode;
}

/**
 * Panneau « Plus » de la barre basse : un dépliant natif, utilisable sans JavaScript.
 * Avec : se referme à la navigation, sur Échap et au toucher en dehors.
 */
export function MenuPlus({ hrefs, className, onglet, children }: PropsMenuPlus) {
  const panneau = useRef<HTMLDetailsElement>(null);
  const chemin = usePathname();

  useEffect(() => {
    const { current } = panneau;
    if (!current?.open) return;
    // Le lien suivi disparaît avec le panneau : la lecture reprend au contenu de la page.
    const avaitLeFocus = current.contains(document.activeElement);
    current.open = false;
    if (avaitLeFocus) document.getElementById(ID_CONTENU)?.focus({ preventScroll: true });
  }, [chemin]);

  useEffect(() => {
    const toucher = (evenement: PointerEvent) => {
      const { current } = panneau;
      if (current?.open && !current.contains(evenement.target as Node)) current.open = false;
    };
    const touche = (evenement: KeyboardEvent) => {
      const { current } = panneau;
      if (evenement.key !== "Escape" || !current?.open) return;
      current.open = false;
      current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", toucher);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("pointerdown", toucher);
      document.removeEventListener("keydown", touche);
    };
  }, []);

  return (
    <details
      ref={panneau}
      className={className}
      data-courant={hrefs.some((href) => etatCourant(href, chemin)) || undefined}
    >
      <summary>{onglet}</summary>
      <div>{children}</div>
    </details>
  );
}
