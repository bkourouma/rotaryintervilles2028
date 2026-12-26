// L'audience est figée au lancement : le compte du comité et le refus des messages
// d'information sont revérifiés juste avant chaque envoi et chaque lien WhatsApp.
import { db } from "@/server/db";

import { CHAMPS_COMPTE, contactsDuCompte, courrielsRefuses } from "../audiences";
import type { CanalMessage, CategorieMessage } from "../constantes";
import { contactsDesabonnes } from "../desabonnement/contacts";

/**
 * Motif d'écarter une ligne, ou `null` :
 * - COMPTE_DESACTIVE, pour toutes les catégories : le compte visé est désactivé ou supprimé ;
 * - DESABONNE, pour une information : l'adresse ou le numéro de la ligne est désabonné, quel
 *   que soit le canal. Pour un membre du comité, ses autres coordonnées et sa préférence de
 *   courriel sont aussi relues.
 */
export async function refusAvantEnvoi(
  { canal, categorie }: { canal: CanalMessage; categorie: CategorieMessage },
  ligne: { source: string | null; email: string | null; telephone: string | null },
): Promise<"COMPTE_DESACTIVE" | "DESABONNE" | null> {
  const contacts = [ligne.email, ligne.telephone];
  const compteId = /^compte:(.+)$/.exec(ligne.source ?? "")?.[1];
  const compte =
    compteId &&
    (await db.compteComite.findUnique({
      where: { id: compteId },
      select: { ...CHAMPS_COMPTE, actif: true },
    }));
  if (compteId && (!compte || !compte.actif)) return "COMPTE_DESACTIVE";
  if (categorie !== "INFORMATION") return null;
  if (compte) {
    if (courrielsRefuses(compte, canal)) return "DESABONNE";
    contacts.push(...contactsDuCompte(compte));
  }
  return (await contactsDesabonnes(contacts)).size > 0 ? "DESABONNE" : null;
}
