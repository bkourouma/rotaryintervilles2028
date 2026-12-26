// Habilitation « communication ». Le profil étant relu à chaque appel, un changement prend
// effet aussitôt.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import type { RoleComite } from "@/server/validation/constantes";

import { peutGererHabilitations, type Profil } from "./droits";

export const MESSAGES_HABILITATION = {
  COMPTE_INTROUVABLE: "Compte introuvable.",
  COMPTE_DESACTIVE: "Ce compte est désactivé.",
} as const;

/** Sans effet, ni trace, si le compte est déjà dans l'état demandé. */
export function definirCommunication(
  compteId: string,
  communication: boolean,
  profil: Profil,
): Promise<object> {
  exiger(peutGererHabilitations(profil));
  return db.$transaction(async (tx) => {
    const avant = await tx.compteComite.findUnique({
      where: { id: compteId },
      select: { actif: true, communication: true },
    });
    if (!avant) throw new ErreurMetier(MESSAGES_HABILITATION.COMPTE_INTROUVABLE, "compteId");
    if (avant.communication === communication) return {};
    if (communication && !avant.actif) {
      throw new ErreurMetier(MESSAGES_HABILITATION.COMPTE_DESACTIVE, "compteId");
    }
    await tx.compteComite.update({ where: { id: compteId }, data: { communication } });
    await journaliser(
      {
        acteur: profil.id,
        action: communication ? "COMMUNICATION_ACCORDEE" : "COMMUNICATION_RETIREE",
        cible: compteId,
      },
      tx,
    );
    return {};
  });
}

export interface CompteHabilite {
  id: string;
  nom: string;
  email: string;
  role: RoleComite;
  /** Un compte désactivé garde son habilitation, sans pouvoir s'en servir. */
  actif: boolean;
}

/** Comptes portant l'habilitation. Un administrateur a les mêmes droits sans elle. */
export async function listerHabilites(profil: Profil): Promise<{ comptes: CompteHabilite[] }> {
  exiger(peutGererHabilitations(profil));
  const comptes = await db.compteComite.findMany({
    where: { communication: true },
    orderBy: [{ nom: "asc" }, { id: "asc" }],
    select: { id: true, nom: true, email: true, role: true, actif: true },
  });
  return { comptes };
}
