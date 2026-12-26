"use client";

import { useSyncExternalStore } from "react";

import { Capsule } from "@/components/ui/Capsule";

const sansAbonnement = () => () => {};

/** Absent sans JavaScript : l’impression du navigateur donne la même feuille. */
export function BoutonImprimer() {
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  if (!pret) return null;
  return (
    <Capsule couleur="lilas" taille="s" onClick={() => window.print()}>
      Imprimer
    </Capsule>
  );
}
