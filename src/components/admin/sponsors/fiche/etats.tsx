// Repères de la fiche : état d’un versement et affichage public.
import { Marque, type SigneMarque, type TonMarque } from "@/components/admin/Statut";
import type { VersementLu } from "@/server/sponsors/engagements";
import type { EtatVersement } from "@/server/sponsors/engagements/totaux";

import { type CleAffichage, LIBELLES_AFFICHAGE, libelleVersement } from "./logique";

type Apparence = { ton: TonMarque; signe: SigneMarque };

const VERSEMENT: Record<EtatVersement, Apparence> = {
  ATTENDU: { ton: "eau", signe: "horloge" },
  A_VALIDER: { ton: "bleu", signe: "attention" },
  VALIDE: { ton: "terre", signe: "coche" },
  ANNULE: { ton: "barre", signe: "barre" },
};
const EN_RETARD: Apparence = { ton: "corail", signe: "attention" };

export function MarqueVersement({
  versement,
}: {
  versement: Pick<VersementLu, "etat" | "enRetard">;
}) {
  const apparence = versement.enRetard ? EN_RETARD : VERSEMENT[versement.etat];
  return <Marque {...apparence}>{libelleVersement(versement)}</Marque>;
}

const AFFICHAGE: Record<CleAffichage, Apparence> = {
  visible: { ton: "terre", signe: "coche" },
  "non-confirme": { ton: "eau", signe: "horloge" },
  "sans-logo": { ton: "corail", signe: "attention" },
  retire: { ton: "barre", signe: "barre" },
};

export function MarqueAffichage({ cle }: { cle: CleAffichage }) {
  return <Marque {...AFFICHAGE[cle]}>{LIBELLES_AFFICHAGE[cle]}</Marque>;
}
