"use client";

import { useActionState } from "react";

import { CorpsFormulaire } from "@/components/admin/FormulaireAction";
import { Depliant } from "../partage/Depliant";
import { soumettreInfos } from "./actions";

/**
 * Titre et description, préremplis. Après un refus, la saisie revient. La page donne une
 * `key` liée à la dernière modification : un succès repart des valeurs enregistrées, replié.
 */
export function FormulaireInfos({
  id,
  titre,
  description,
  retour,
  maxTitre,
  maxDescription,
}: {
  id: string;
  titre: string;
  description: string;
  retour: string;
  maxTitre: number;
  maxDescription: number;
}) {
  const [etat, soumettre, attente] = useActionState(
    soumettreInfos,
    { valeurs: { titre, description } },
    `${retour}#modifier`,
  );
  return (
    <Depliant
      ancre="modifier"
      libelle="Modifier le titre et la description"
      ouvert={etat.erreurs !== undefined}
    >
      <CorpsFormulaire
        etat={etat}
        soumettre={soumettre}
        attente={attente}
        retour={retour}
        champs={{ id }}
        saisies={[
          { nom: "titre", label: "Titre", required: true, maxLength: maxTitre },
          {
            nom: "description",
            label: "Description",
            lignes: 4,
            maxLength: maxDescription,
          },
        ]}
        envoyer="Enregistrer"
        enCours="Enregistrement…"
      />
    </Depliant>
  );
}
