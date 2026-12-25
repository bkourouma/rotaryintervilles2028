import type { Metadata } from "next";

import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { Parcours } from "@/components/inscription/parcours/Parcours";

export const metadata: Metadata = {
  title: "Inscription · Daloa 2028",
  description:
    "Inscrivez-vous, seul ou en groupe, à la 45e Réunion Intervilles des Clubs Rotary de Côte d’Ivoire, à Daloa, en février 2028.",
};

export default async function PageInscription() {
  return <Parcours mode={await lireModePaiement()} />;
}
