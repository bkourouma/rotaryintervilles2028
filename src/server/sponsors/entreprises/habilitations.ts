// Habilitation « sponsoring » : attribuée et retirée par un administrateur.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";
import type { RoleComite } from "@/server/validation/constantes";

import { PREFIXE_RELANCE_SPONSOR } from "../constantes";
import { peutGererHabilitationSponsoring, type ProfilSponsoring } from "../droits";
import { MESSAGES_ENTREPRISE } from "./commun";

/** Sans effet, ni trace, si le compte est déjà dans l'état demandé. */
export function definirSponsoring(
  compteId: string,
  sponsoring: boolean,
  profil: ProfilSponsoring,
): Promise<object> {
  exiger(peutGererHabilitationSponsoring(profil));
  return db.$transaction(async (tx) => {
    const avant = await tx.compteComite.findUnique({
      where: { id: compteId },
      select: { actif: true, role: true, sponsoring: true },
    });
    if (!avant) throw new ErreurMetier(MESSAGES_ENTREPRISE.COMPTE_INTROUVABLE, "compteId");
    if (avant.sponsoring === sponsoring) return {};
    if (sponsoring && !avant.actif) {
      throw new ErreurMetier(MESSAGES_ENTREPRISE.COMPTE_DESACTIVE, "compteId");
    }
    await tx.compteComite.update({ where: { id: compteId }, data: { sponsoring } });
    // Les annonces de relance disparaissent avec l'accès ; un administrateur le garde.
    if (!sponsoring && avant.role !== "ADMINISTRATEUR") {
      await tx.notification.deleteMany({
        where: { compteId, cle: { startsWith: PREFIXE_RELANCE_SPONSOR } },
      });
    }
    await journaliser(
      {
        acteur: profil.id,
        action: sponsoring ? "SPONSORING_ACCORDE" : "SPONSORING_RETIRE",
        cible: compteId,
      },
      tx,
    );
    return {};
  });
}

export interface CompteSponsoring {
  compteId: string;
  nom: string;
  role: RoleComite;
  actif: boolean;
  /** Habilitation. Un administrateur actif a accès au module même sans elle. */
  sponsoring: boolean;
}

/** Tous les comptes, habilités ou non, par nom. */
export async function listerHabilitations(
  profil: ProfilSponsoring,
): Promise<{ comptes: CompteSponsoring[] }> {
  exiger(peutGererHabilitationSponsoring(profil));
  const comptes = await db.compteComite.findMany({
    orderBy: [{ nom: "asc" }, { id: "asc" }],
    select: { id: true, nom: true, role: true, actif: true, sponsoring: true },
  });
  return { comptes: comptes.map(({ id, ...reste }) => ({ compteId: id, ...reste })) };
}
