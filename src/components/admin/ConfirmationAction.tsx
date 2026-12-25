"use client";

import { useActionState, useState } from "react";

import { type CouleurCapsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

import styles from "./ConfirmationAction.module.css";
import { ETAT_INITIAL } from "./etatFormulaire";
import { CorpsFormulaire, type PropsFormulaireAction } from "./FormulaireAction";

interface PropsConfirmationAction extends PropsFormulaireAction {
  /** Unique dans la page, sans donnée personnelle : ancre du dépliant. */
  ancre: string;
  /** Premier temps : libellé court de la commande. */
  libelle: string;
  /** Complément lu par les lecteurs d’écran (« le paiement de DAL-… »). */
  precision: string;
  couleurLibelle?: CouleurCapsule;
  /** Les dépliants de même groupe s’excluent : en ouvrir un referme l’autre. */
  groupe?: string;
}

/** Le second temps ne reste pas caché sous la barre basse. */
function amenerConfirmation(depliant: HTMLDetailsElement) {
  depliant.querySelector('[type="submit"]')?.scrollIntoView({ block: "nearest" });
}

/**
 * Action sensible en deux temps, sans fenêtre modale : un dépliant natif rappelle ce qui va
 * se passer (`children`), puis demande la confirmation. Fonctionne sans JavaScript.
 */
export function ConfirmationAction({
  ancre,
  libelle,
  precision,
  couleurLibelle = "jaune",
  groupe,
  action,
  ...formulaire
}: PropsConfirmationAction) {
  // Sans JavaScript, l’adresse ramène au dépliant, resté ouvert sur son message.
  const [etat, soumettre, attente] = useActionState(
    action,
    ETAT_INITIAL,
    `${formulaire.retour}#${ancre}`,
  );
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);

  return (
    <details
      name={groupe}
      open={refuse || undefined}
      onToggle={({ currentTarget: depliant }) => {
        setOuvert(depliant.open);
        // Après un refus, le message d’erreur prend le focus : la page ne bouge pas ici.
        if (depliant.open && !refuse) amenerConfirmation(depliant);
      }}
      className={styles.depliant}
    >
      <summary
        id={ancre}
        className={[
          capsule.capsule,
          capsule[couleurLibelle],
          capsule.s,
          capsule.point,
          styles.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          {libelle}
          <span className="lecteur-seul"> {precision}</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={styles.panneau}>
        <CorpsFormulaire {...formulaire} etat={etat} soumettre={soumettre} attente={attente} />
      </div>
    </details>
  );
}
