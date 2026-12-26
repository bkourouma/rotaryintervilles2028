import type { Metadata } from "next";

import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { Suivi } from "@/components/inscription/suivi/Suivi";

export const metadata: Metadata = {
  title: "Suivre mon inscription · Daloa 2028",
  robots: { index: false, follow: false },
};

export default async function PageSuivi() {
  return <Suivi mode={await lireModePaiement()} />;
}
