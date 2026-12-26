import { apostrophes } from "@/components/admin/format";
import { Marque, type SigneMarque, type TonMarque } from "@/components/admin/Statut";
import {
  LIBELLES_STATUT_CAMPAGNE,
  LIBELLE_NUMERO_INJOIGNABLE,
  LIBELLES_STATUT_DESTINATAIRE,
  NUMERO_INJOIGNABLE,
  type StatutCampagne,
  type StatutDestinataire,
} from "@/server/communication/constantes";

type Apparence = { ton: TonMarque; signe: SigneMarque };

const CAMPAGNE: Record<StatutCampagne, Apparence> = {
  BROUILLON: { ton: "eau", signe: "egal" },
  PLANIFIEE: { ton: "bleu", signe: "horloge" },
  EN_COURS: { ton: "jaune", signe: "fleche" },
  TERMINEE: { ton: "terre", signe: "coche" },
  ANNULEE: { ton: "barre", signe: "barre" },
};

const DESTINATAIRE: Record<StatutDestinataire, Apparence> = {
  EN_ATTENTE: { ton: "eau", signe: "horloge" },
  A_ENVOYER: { ton: "jaune", signe: "fleche" },
  ENVOYE: { ton: "terre", signe: "coche" },
  MARQUE_ENVOYE: { ton: "terre", signe: "coche" },
  ECHEC: { ton: "corail", signe: "croix" },
  ECARTE: { ton: "barre", signe: "barre" },
  ANNULE: { ton: "barre", signe: "barre" },
};

/** Statut d’une campagne. */
export function StatutDeCampagne({ statut }: { statut: StatutCampagne }) {
  return <Marque {...CAMPAGNE[statut]}>{apostrophes(LIBELLES_STATUT_CAMPAGNE[statut])}</Marque>;
}

/** Statut d’une ligne d’envoi. */
export function StatutDeLigne({
  statut,
  erreur,
}: {
  statut: StatutDestinataire;
  erreur?: string | null;
}) {
  const injoignable = statut === "ECHEC" && erreur === NUMERO_INJOIGNABLE;
  return (
    <Marque {...DESTINATAIRE[statut]}>
      {injoignable ? LIBELLE_NUMERO_INJOIGNABLE : LIBELLES_STATUT_DESTINATAIRE[statut]}
    </Marque>
  );
}
