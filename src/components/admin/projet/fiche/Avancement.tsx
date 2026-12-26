"use client";

import { useActionState } from "react";

import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import { Depliant } from "./Depliant";
import { soumettreAvancement } from "./soumissions";

interface PropsAvancement {
  id: string;
  avancement: number;
  retour: string;
}

/** Noter le pourcentage d’avancement, sans JavaScript aussi. */
export function Avancement(props: PropsAvancement) {
  // Remonté à chaque nouvelle valeur : le dépliant se referme après la réussite.
  return <Formulaire key={props.avancement} {...props} />;
}

function Formulaire({ id, avancement, retour }: PropsAvancement) {
  const [etat, soumettre, attente] = useActionState(
    soumettreAvancement,
    ETAT_INITIAL,
    `${retour}#avancement`,
  );
  const refuse = etat.erreurs !== undefined;
  return (
    <Depliant ancre="avancement" groupe="changer-statut" libelle="Noter l’avancement" refuse={refuse}>
      <CorpsFormulaire
        etat={refuse ? etat : { valeurs: { avancement: String(avancement) } }}
        soumettre={soumettre}
        attente={attente}
        retour={retour}
        champs={{ id }}
        saisies={[
          {
            nom: "avancement",
            label: "Avancement, en pourcentage",
            aide: "Un nombre entier de 0 à 100.",
            type: "number",
            inputMode: "numeric",
            required: true,
          },
        ]}
        envoyer="Enregistrer l’avancement"
        enCours="Enregistrement…"
      />
    </Depliant>
  );
}
