// Droits propres aux formulaires d’activité. Côté serveur seulement.
import { peutCreerActivite, type Profil } from "@/server/projet/droits";
import { type CommissionId, IDS_COMMISSION } from "@/server/projet/referentiel";

/** Commissions dans lesquelles ce compte peut créer une activité. Vide : page réservée. */
export function commissionsCreables(profil: Profil | null): CommissionId[] {
  return profil ? IDS_COMMISSION.filter((id) => peutCreerActivite(profil, id)) : [];
}
