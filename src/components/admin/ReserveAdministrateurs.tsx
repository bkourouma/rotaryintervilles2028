import { Capsule } from "@/components/ui/Capsule";

import { EtatVide } from "./EtatVide";
import { ACCUEIL_COMITE } from "./url";

/** Page fermée à un MEMBRE. À rendre avant toute lecture de données. */
export function ReserveAdministrateurs() {
  return (
    <EtatVide
      niveau={1}
      titre="Page réservée aux administrateurs"
      actions={<Capsule href={ACCUEIL_COMITE}>Tableau de bord</Capsule>}
    >
      Votre compte ne donne pas accès à cette page. Si vous en avez besoin, demandez à un
      administrateur du comité.
    </EtatVide>
  );
}
