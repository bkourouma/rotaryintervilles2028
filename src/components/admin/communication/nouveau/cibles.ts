// Cibles proposées à un compte : celles que `peutEcrire` lui accorde, et elles seules. Module
// pur ; le moteur revérifie à chaque aperçu, enregistrement, essai et lancement.
import { TYPES_CIBLE, type TypeCible } from "@/server/communication/constantes";
import { peutEcrire, type Profil } from "@/server/communication/droits";
import type { SelectionComite } from "@/server/communication/validation/audiences";
import { COMMISSIONS, type CommissionId } from "@/server/projet/referentiel";

export interface CiblesPermises {
  types: TypeCible[];
  selections: SelectionComite[];
  commissions: { id: CommissionId; nom: string }[];
}

export function ciblesPermises(profil: Profil): CiblesPermises {
  const commissions = COMMISSIONS.filter(({ id }) =>
    peutEcrire(profil, { typeCible: "COMITE", commission: id }),
  ).map(({ id, nom }) => ({ id, nom }));
  const selections: SelectionComite[] = [
    // Ces trois sélections ne sont bornées à aucune commission.
    ...(peutEcrire(profil, { typeCible: "COMITE", commission: null })
      ? (["TOUS", "RESPONSABLES", "ROLE"] as const)
      : []),
    ...(commissions.length > 0 ? (["COMMISSION"] as const) : []),
  ];
  return {
    types: TYPES_CIBLE.filter((typeCible) =>
      typeCible === "COMITE"
        ? selections.length > 0
        : peutEcrire(profil, { typeCible, commission: null }),
    ),
    selections,
    commissions,
  };
}
