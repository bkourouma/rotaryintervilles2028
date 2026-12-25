import type { Metadata } from "next";

import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { issueUrl, referenceUrl } from "@/components/inscription/suivi/logique";
import { Retour } from "@/components/inscription/suivi/Retour";

export const metadata: Metadata = {
  title: "Retour de paiement · Daloa 2028",
  robots: { index: false, follow: false },
};

export default async function PageRetour({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[]; issue?: string | string[] }>;
}) {
  const parametres = await searchParams;
  const reference = referenceUrl(parametres.reference);

  return (
    <Retour
      key={reference}
      mode={await lireModePaiement()}
      reference={reference}
      issue={issueUrl(parametres.issue)}
    />
  );
}
