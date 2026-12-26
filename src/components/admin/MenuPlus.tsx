"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { ID_CONTENU } from "@/components/site/LienEvitement";

import { etatCourant } from "./navigation.courant";

interface PropsMenuPlus {
  /** Liens du panneau, pour marquer l’onglet quand l’un d’eux est courant. */
  liens: readonly { href: string; couvertes?: readonly string[] }[];
  className?: string;
  onglet: ReactNode;
  children: ReactNode;
}

/**
 * Panneau « Plus » de la barre basse : un dépliant natif, utilisable sans JavaScript.
 * Avec : se referme à la navigation, sur Échap, au toucher en dehors et quand le focus en sort.
 */
export function MenuPlus({ liens, className, onglet, children }: PropsMenuPlus) {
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
    // Toucher en dehors, ou focus passé ailleurs. `focusin` voit aussi le retour depuis la
    // barre du navigateur ; un toucher qui ne donne le focus à rien ne ferme rien.
    const sortir = (evenement: Event) => {
      const { current } = panneau;
      if (current?.open && !current.contains(evenement.target as Node)) current.open = false;
    };
    const touche = (evenement: KeyboardEvent) => {
      const { current } = panneau;
      if (evenement.key !== "Escape" || !current?.open) return;
      current.open = false;
      current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", sortir);
    document.addEventListener("focusin", sortir);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("pointerdown", sortir);
      document.removeEventListener("focusin", sortir);
      document.removeEventListener("keydown", touche);
    };
  }, []);

  return (
    <details
      ref={panneau}
      className={className}
      data-courant={
        liens.some(({ href, couvertes }) => etatCourant(href, chemin, couvertes)) || undefined
      }
    >
      <summary>{onglet}</summary>
      <div>{children}</div>
    </details>
  );
}
