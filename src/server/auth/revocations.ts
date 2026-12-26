// Sessions fermées par une déconnexion. Un jeton signé reste authentique jusqu'à son
// expiration : seule cette liste, relue à chaque requête, empêche d'en rejouer une copie.
import { db } from "@/server/db";

import { DUREES_MS } from "./jetons";

/** Vrai si la session a été fermée. Une base indisponible lève : rien n'est accordé. */
export async function sessionRevoquee(id: string): Promise<boolean> {
  const ligne = await db.sessionRevoquee.findUnique({ where: { id }, select: { id: true } });
  return ligne !== null;
}

/**
 * Révoque une session, dont le jeton doit avoir été authentifié : sinon n'importe qui
 * remplirait la table. Révoquer deux fois la même session est sans effet.
 */
export async function revoquerSession(id: string): Promise<void> {
  const maintenant = Date.now();
  // Borne haute : aucun jeton encore valable ne peut expirer après cette date.
  const expireLe = new Date(maintenant + DUREES_MS.session);
  await db.sessionRevoquee.upsert({ where: { id }, create: { id, expireLe }, update: {} });
  try {
    // La purge suit le rythme des déconnexions, seules à faire grossir la table.
    await db.sessionRevoquee.deleteMany({ where: { expireLe: { lte: new Date(maintenant) } } });
  } catch {
    // La session est bien révoquée ; la prochaine déconnexion refera la purge.
  }
}
