"use client";

import { useActionState } from "react";

import { ChoixCapsules } from "@/components/ui/ChoixCapsules";

import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import { soumettrePreferences } from "./soumissions";

export function Preferences({ actif, retour }: { actif: boolean; retour: string }) {
  const [etat, soumettre, attente] = useActionState(soumettrePreferences, ETAT_INITIAL, retour);
  return (
    <CorpsFormulaire
      etat={etat}
      soumettre={soumettre}
      attente={attente}
      retour={retour}
      envoyer="Enregistrer"
      enCours="Enregistrement…"
    >
      <ChoixCapsules
        // La réinitialisation après l’envoi reprend la valeur enregistrée.
        key={String(actif)}
        legende="Rappels par e-mail"
        name="rappelsCourriel"
        type="checkbox"
        options={[{ valeur: "oui", libelle: "Recevoir les e-mails de rappel" }]}
        defaultValue={actif ? ["oui"] : []}
      />
    </CorpsFormulaire>
  );
}
