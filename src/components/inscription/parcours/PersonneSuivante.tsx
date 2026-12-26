import { Capsule } from "@/components/ui/Capsule";

import type { Saisie } from "./etat";
import { nomPersonne } from "./presentation";

/** Au bas d’une fiche : passe à la personne suivante, ou replie la dernière. */
export function PersonneSuivante({
  saisie,
  rang,
  ouvrir,
}: {
  saisie: Saisie;
  rang: number;
  ouvrir: (cle: string | null) => void;
}) {
  const suivante = saisie.participants[rang + 1];
  return (
    <Capsule
      couleur="lilas"
      taille="s"
      icone={suivante ? "fleche" : "coche"}
      onClick={() => ouvrir(suivante?.cle ?? null)}
    >
      {suivante ? "Personne suivante" : "Fermer la fiche"}
      {suivante ? (
        <span className="lecteur-seul">
          {" "}
          : {nomPersonne(suivante, `participant ${rang + 2}`)}
        </span>
      ) : null}
    </Capsule>
  );
}
