"use client";

import { useSyncExternalStore } from "react";

import type { ModePaiement } from "@/components/inscription/paiement/mode";

import { Attente } from "./Attente";
import { ParcoursActif } from "./ParcoursActif";

const sansAbonnement = () => () => {};

/**
 * La saisie vit dans la mémoire du navigateur, inconnue du serveur : celui-ci rend l’attente,
 * et le parcours se monte une fois la page hydratée, déjà à la bonne étape.
 */
export function Parcours({ mode }: { mode: ModePaiement }) {
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  return pret ? <ParcoursActif mode={mode} /> : <Attente />;
}
