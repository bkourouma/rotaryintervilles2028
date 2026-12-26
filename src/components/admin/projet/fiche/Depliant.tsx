"use client";

import { type ReactNode, useState } from "react";

import { type CouleurCapsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

import depliant from "../../ConfirmationAction.module.css";

interface PropsDepliant {
  ancre: string;
  groupe: string;
  libelle: string;
  /** Complément lu par les lecteurs d’écran. */
  precision?: string;
  couleur?: CouleurCapsule;
  /** Ouvert d’office après un refus, sans JavaScript aussi. */
  refuse: boolean;
  children: ReactNode;
}

/** Commande qui ouvre un formulaire sur place (même forme que `ConfirmationAction`). */
export function Depliant({
  ancre,
  groupe,
  libelle,
  precision,
  couleur = "lilas",
  refuse,
  children,
}: PropsDepliant) {
  const [ouvert, setOuvert] = useState(refuse);
  return (
    <details
      name={groupe}
      open={refuse || undefined}
      onToggle={({ currentTarget }) => setOuvert(currentTarget.open)}
      className={depliant.depliant}
    >
      <summary
        id={ancre}
        className={[
          capsule.capsule,
          capsule[couleur],
          capsule.s,
          capsule.point,
          depliant.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          {libelle}
          {precision ? <span className="lecteur-seul"> {precision}</span> : null}
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={depliant.panneau}>{children}</div>
    </details>
  );
}
