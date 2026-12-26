import type { ReactNode } from "react";

import confirmation from "@/components/admin/ConfirmationAction.module.css";
import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

/**
 * Dépliant natif à capsule lilas, de même dessin que `ConfirmationAction`, pour un contenu
 * qui garde son propre état. À poser dans une rangée de commandes (flex).
 */
export function Depliant({
  ancre,
  libelle,
  ouvert = false,
  panneau = confirmation.panneau,
  children,
}: {
  ancre: string;
  libelle: string;
  /** Ouvert d’emblée : un refus reste sous les yeux, avec ou sans JavaScript. */
  ouvert?: boolean;
  /** Classe du contenu, si le contour du panneau n’a pas lieu d’être. */
  panneau?: string;
  children: ReactNode;
}) {
  return (
    <details open={ouvert || undefined} className={confirmation.depliant}>
      <summary
        id={ancre}
        className={`${capsule.capsule} ${capsule.lilas} ${capsule.s} ${capsule.point} ${confirmation.commande}`}
      >
        <span className={capsule.libelle}>{libelle}</span>
        <Pastille icone="point" />
      </summary>
      <div className={panneau}>{children}</div>
    </details>
  );
}
