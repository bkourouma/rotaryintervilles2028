// Logique d’affichage des notifications. Module pur.
import type { NotificationLue } from "@/server/projet/notifications";

import { lienActivite } from "../socle/CarteActivite";

export const FILTRES = ["non-lues"] as const;

/**
 * Objet à ouvrir. `null` : pas d’écran pour cet objet (les dépenses n’en ont pas encore).
 */
export function lienNotification({
  activiteId,
  compteRenduId,
}: Pick<NotificationLue, "activiteId" | "compteRenduId">): {
  href: string;
  libelle: string;
} | null {
  if (activiteId) return { href: lienActivite(activiteId), libelle: "Ouvrir l’activité" };
  if (compteRenduId) {
    return {
      href: `/admin/projet/reunions/${encodeURIComponent(compteRenduId)}`,
      libelle: "Ouvrir le compte rendu",
    };
  }
  return null;
}
