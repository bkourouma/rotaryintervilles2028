import type { ResumeActivite } from "@/server/projet/lectures/vues";
import type { Profil } from "@/server/projet/profil";

import { ChangerStatut } from "../socle/ChangerStatut";
import { statutsPermis } from "../socle/droits";

/** Commande de statut d’une carte (`actions` de `ListeActivites`), rien sans droit. */
export const actionStatut = (profil: Profil, retour: string) =>
  function ActionStatut(activite: ResumeActivite) {
    const { id, titre, statut } = activite;
    const permis = statutsPermis(profil, activite);
    return permis.length > 0 ? (
      <ChangerStatut activite={{ id, titre, statut }} permis={permis} retour={retour} />
    ) : null;
  };
