import { useId } from "react";

import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { MessageChamp } from "@/components/ui/MessageChamp";

import styles from "./AccordInformation.module.css";

const LIBELLES = {
  soi: "J’accepte de recevoir les actualités de l’événement par e-mail ou WhatsApp.",
  tiers: "Cette personne accepte de recevoir les actualités de l’événement par e-mail ou WhatsApp.",
  club: "Le contact du club accepte de recevoir les actualités de l’événement par e-mail ou WhatsApp.",
} as const;

const AIDE_ACCORD =
  "Facultatif. Les informations pratiques liées à l’inscription sont envoyées dans tous les cas. Désabonnement possible à tout moment.";

/** Accord facultatif aux messages d’information, non coché tant qu’on n’y a pas touché. */
export function AccordInformation({
  name,
  pour,
  coche,
  surChange,
}: {
  name: string;
  /** Qui répond : la personne elle-même, le payeur pour un participant, ou pour un club. */
  pour: keyof typeof LIBELLES;
  coche: boolean;
  surChange: (valeur: boolean) => void;
}) {
  const idAide = useId();
  return (
    <div className={styles.accord}>
      <ChoixCapsules
        type="checkbox"
        legende="Actualités de l’événement"
        name={name}
        empile
        options={[{ valeur: "oui", libelle: LIBELLES[pour] }]}
        defaultValue={coche ? ["oui"] : []}
        aria-describedby={idAide}
        onChange={(evenement) =>
          surChange((evenement.target as unknown as HTMLInputElement).checked)
        }
      />
      <MessageChamp id={idAide}>{AIDE_ACCORD}</MessageChamp>
    </div>
  );
}
