// Résultat d’une lecture, côté page.
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import type { Resultat } from "@/server/types";

import { exigerResultat, sessionRefusee } from "../../garde";

export type Lecture<T> =
  | { acces: "ok"; donnees: { ok: true } & T }
  | { acces: "refuse" }
  | { acces: "introuvable"; message: string };

/**
 * `refuse` : afficher `PageReservee` ; `introuvable` : `Introuvable`. Session coupée :
 * redirection vers la connexion. Tout autre échec lève (écran d’erreur).
 */
export function lireOuRefuser<T extends object>(resultat: Resultat<T>): Lecture<T> {
  if (!resultat.ok && !sessionRefusee(resultat)) {
    const messages = Object.values(resultat.erreurs).flat();
    if (messages.includes(DROITS_INSUFFISANTS)) return { acces: "refuse" };
    const message = messages.find((texte) => texte.endsWith("introuvable."));
    if (message) return { acces: "introuvable", message };
  }
  return { acces: "ok", donnees: exigerResultat(resultat) };
}
