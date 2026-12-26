"use client";

// Déplacement en deux temps, comme `ConfirmationAction`, avec une liste déroulante qui garde
// le choix après un refus.
import { useActionState } from "react";

import { ETAT_INITIAL } from "@/components/admin/etatFormulaire";
import { CorpsFormulaire } from "@/components/admin/FormulaireAction";
import confirmation from "@/components/admin/ConfirmationAction.module.css";
import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import {
  ListeDeroulante,
  type OptionListe,
} from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";

import { deplacerDossierAction } from "./actions";

export function DeplacementDossier({
  id,
  retour,
  consequence,
  options,
}: {
  id: string;
  retour: string;
  /** Ce qui suivra le dossier. */
  consequence: string;
  options: readonly OptionListe[];
}) {
  const [etat, soumettre, attente] = useActionState(
    deplacerDossierAction,
    ETAT_INITIAL,
    `${retour}#deplacer`,
  );
  const refus = etat.erreurs !== undefined;

  return (
    <details
      name="dossier"
      open={refus || undefined}
      className={confirmation.depliant}
    >
      <summary
        id="deplacer"
        className={`${capsule.capsule} ${capsule.lilas} ${capsule.s} ${capsule.point} ${confirmation.commande}`}
      >
        <span className={capsule.libelle}>
          Déplacer<span className="lecteur-seul"> ce dossier</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={confirmation.panneau}>
        <CorpsFormulaire
          etat={etat}
          soumettre={soumettre}
          attente={attente}
          retour={retour}
          champs={{ id }}
          envoyer="Confirmer le déplacement"
          enCours="Déplacement…"
        >
          <Texte>{consequence}</Texte>
          <ListeDeroulante
            label="Destination"
            name="destination"
            required
            options={options}
            defaultValue={etat.valeurs?.destination}
          />
        </CorpsFormulaire>
      </div>
    </details>
  );
}
