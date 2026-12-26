"use client";

import { useActionState, useMemo } from "react";

import { type ActionFormulaire, ETAT_INITIAL } from "@/components/admin/etatFormulaire";
import { CorpsFormulaire } from "@/components/admin/FormulaireAction";

/** `FormulaireAction` avec les dates enregistrées préremplies : un champ vide les efface. */
export function FormulaireExercice({
  action,
  retour,
  initiales,
}: {
  action: ActionFormulaire;
  retour: string;
  initiales: { dateDebut: string; dateFin: string };
}) {
  const [etat, soumettre, attente] = useActionState(action, ETAT_INITIAL, retour);
  const { dateDebut, dateFin } = initiales;
  // Mémorisé : le corps du formulaire reprend le focus à chaque nouvel état.
  const rempli = useMemo(
    () => ({ ...etat, valeurs: { dateDebut, dateFin, ...etat.valeurs } }),
    [etat, dateDebut, dateFin],
  );
  return (
    <CorpsFormulaire
      etat={rempli}
      soumettre={soumettre}
      attente={attente}
      retour={retour}
      saisies={[
        { nom: "dateDebut", label: "Début de l’exercice", type: "date" },
        { nom: "dateFin", label: "Fin de l’exercice", type: "date" },
      ]}
      envoyer="Enregistrer les dates"
      enCours="Enregistrement"
    />
  );
}
