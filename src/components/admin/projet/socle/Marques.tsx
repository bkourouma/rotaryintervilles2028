// Repères de la gestion de projet : signe, libellé et aplat (`Marque`).
import {
  LIBELLES_PRIORITE_ACTIVITE,
  LIBELLES_STATUT_ACTIVITE,
  LIBELLES_STATUT_JALON,
  type PrioriteActivite,
  type StatutActivite,
  type StatutCompteRendu,
  type StatutJalon,
} from "@/server/projet/constantes";

import { Marque, type SigneMarque, type TonMarque } from "../../Statut";
import { texteRetard } from "./formats";

type Apparence = { ton: TonMarque; signe: SigneMarque };

const ACTIVITE: Record<StatutActivite, Apparence> = {
  A_FAIRE: { ton: "eau", signe: "horloge" },
  EN_COURS: { ton: "bleu", signe: "fleche" },
  BLOQUEE: { ton: "corail", signe: "attention" },
  TERMINEE: { ton: "terre", signe: "coche" },
  ANNULEE: { ton: "barre", signe: "barre" },
};

const PRIORITE: Record<PrioriteActivite, Apparence> = {
  BASSE: { ton: "eau", signe: "barre" },
  NORMALE: { ton: "eau", signe: "egal" },
  HAUTE: { ton: "jaune", signe: "plus" },
  CRITIQUE: { ton: "corail", signe: "attention" },
};

const JALON: Record<StatutJalon, Apparence> = {
  A_VENIR: { ton: "eau", signe: "horloge" },
  ATTEINT: { ton: "terre", signe: "coche" },
  ANNULE: { ton: "barre", signe: "barre" },
};

export function MarqueStatutActivite({ statut }: { statut: StatutActivite }) {
  return <Marque {...ACTIVITE[statut]}>{LIBELLES_STATUT_ACTIVITE[statut]}</Marque>;
}

/** « Priorité haute ». */
export function MarquePriorite({ priorite }: { priorite: PrioriteActivite }) {
  return (
    <Marque {...PRIORITE[priorite]}>
      Priorité {LIBELLES_PRIORITE_ACTIVITE[priorite].toLowerCase()}
    </Marque>
  );
}

/** Rien si l’échéance n’est pas passée. Ne pas poser sur une activité close. */
export function MarqueRetard({ echeance, jour }: { echeance: string | null; jour: string }) {
  const texte = texteRetard(echeance, jour);
  return texte ? (
    <Marque ton="corail" signe="horloge">
      {texte}
    </Marque>
  ) : null;
}

/** `depasse` : encore « à venir » alors que son échéance est passée (`VueJalon.depasse`). */
export function MarqueStatutJalon({ statut, depasse }: { statut: StatutJalon; depasse?: boolean }) {
  if (depasse) {
    return (
      <Marque ton="corail" signe="attention">
        Dépassé
      </Marque>
    );
  }
  return <Marque {...JALON[statut]}>{LIBELLES_STATUT_JALON[statut]}</Marque>;
}

/** Le statut `VALIDE` du moteur se dit « Publié » à l’écran. */
export function MarqueStatutCompteRendu({ statut }: { statut: StatutCompteRendu }) {
  return statut === "VALIDE" ? (
    <Marque ton="terre" signe="coche">
      Publié
    </Marque>
  ) : (
    <Marque ton="eau" signe="egal">
      Brouillon
    </Marque>
  );
}
