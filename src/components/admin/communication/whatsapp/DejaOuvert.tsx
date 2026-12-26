"use client";

import { useSyncExternalStore } from "react";

import { Bandeau } from "@/components/ui/Bandeau";

import { derniereOuverture, suivreOuverture } from "./ouverture";

/**
 * La ligne n’est plus à envoyer alors que WhatsApp a été ouvert pour elle sur cet appareil : le
 * message est peut-être parti. Rien sans JavaScript, où l’ouverture n’est pas retenue.
 */
export function DejaOuvert({ destinataireId }: { destinataireId: string }) {
  const ouverte = useSyncExternalStore(suivreOuverture, derniereOuverture, () => null);
  if (ouverte !== destinataireId) return null;
  return (
    <Bandeau titre="Vous aviez ouvert WhatsApp pour cette personne">
      Si le message est déjà parti, il ne peut plus être marqué comme envoyé ici. Sinon, ne
      l’envoyez pas.
    </Bandeau>
  );
}
