import type { ReactNode } from "react";

import { voirActivites } from "@/components/admin/projet/activites/raccourcis";
import { Capsule } from "@/components/ui/Capsule";

/** Ouvre la liste des activités déjà filtrée, sans rien mettre dans l’adresse. */
export function LienListe({
  champs,
  precision,
  children,
}: {
  champs: {
    commission?: string;
    enRetard?: "on";
    statut?: string;
    responsableId?: string;
    periode?: string;
  };
  /** Complément lu par les lecteurs d’écran. */
  precision?: string;
  children: ReactNode;
}) {
  return (
    <form action={voirActivites}>
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      <Capsule type="submit" couleur="lilas" taille="s">
        {children}
        {precision ? <span className="lecteur-seul"> {precision}</span> : null}
      </Capsule>
    </form>
  );
}
