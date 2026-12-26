import { Marque, type SigneMarque, type TonMarque } from "@/components/admin/Statut";
import { type EtapeSponsor, LIBELLES_ETAPE_SPONSOR } from "@/server/sponsors/constantes";

const APPARENCES: Record<EtapeSponsor, { ton: TonMarque; signe: SigneMarque }> = {
  IDENTIFIE: { ton: "eau", signe: "plus" },
  CONTACTE: { ton: "eau", signe: "fleche" },
  PROPOSITION_ENVOYEE: { ton: "bleu", signe: "fleche" },
  EN_NEGOCIATION: { ton: "jaune", signe: "egal" },
  CONFIRME: { ton: "terre", signe: "coche" },
  REFUSE: { ton: "corail", signe: "croix" },
  SANS_SUITE: { ton: "barre", signe: "barre" },
};

/** Étape du démarchage : un signe, un libellé, un aplat. */
export function MarqueEtape({ etape }: { etape: EtapeSponsor }) {
  return <Marque {...APPARENCES[etape]}>{LIBELLES_ETAPE_SPONSOR[etape]}</Marque>;
}
