import type { Metadata } from "next";

import { InscriptionClub } from "@/components/inscription/club/InscriptionClub";
import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { COTISATION_CLUB_FCFA } from "@/content/formules";
import { formatFCFA } from "@/lib/format";

export const metadata: Metadata = {
  title: "Inscription d’un club · Daloa 2028",
  description: `Inscrivez votre club à la 45e Réunion Intervilles de Daloa. Cotisation à taux unique : ${formatFCFA(COTISATION_CLUB_FCFA)}.`,
};

export default async function PageInscriptionClub() {
  return <InscriptionClub mode={await lireModePaiement()} />;
}
