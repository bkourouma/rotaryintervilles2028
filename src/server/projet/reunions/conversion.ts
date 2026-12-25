// Conversion d'une action décidée en activité liée au compte rendu.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { erreursZod } from "@/server/types";

import { creerActiviteDans } from "../activites/creation";
import {
  exiger,
  exigerVisible,
  peutConvertirAction,
  peutCreerCompteRendu,
  peutVoirCompteRendu,
} from "../droits";
import type { Profil } from "../profil";
import { creationActiviteSchema } from "../validation/activites";
import type { ConversionAction } from "../validation/reunions";

import { MESSAGES_COMPTE_RENDU as MESSAGES } from "./commun";

export function convertirAction(
  saisie: ConversionAction,
  profil: Profil,
): Promise<{ activiteId: string }> {
  // La transaction tient le verrou d'écriture : un second appel simultané relit
  // l'action après le premier et la trouve déjà convertie.
  return db.$transaction(async (tx) => {
    const action = exigerVisible(
      await tx.actionDecidee.findUnique({
        where: { id: saisie.actionId },
        include: { compteRendu: { select: { commission: true, statut: true } } },
      }),
      ({ compteRendu }) => peutVoirCompteRendu(profil, compteRendu),
      MESSAGES.ACTION_INTROUVABLE,
    );
    const { compteRendu } = action;
    exiger(peutCreerCompteRendu(profil, compteRendu));
    if (compteRendu.statut !== "VALIDE") throw new ErreurMetier(MESSAGES.NON_VALIDE);
    if (action.activiteId !== null) throw new ErreurMetier(MESSAGES.DEJA_CONVERTIE);
    const commission = saisie.commission ?? action.commission ?? compteRendu.commission;
    if (!commission) throw new ErreurMetier(MESSAGES.COMMISSION_REQUISE, "commission");

    // `creerActiviteDans` ne revalide pas : le schéma d'activité s'en charge ici.
    const lu = creationActiviteSchema.safeParse({
      titre: saisie.titre ?? action.libelle,
      description: saisie.description,
      commission,
      responsableId:
        saisie.responsableId === undefined ? action.responsableId : saisie.responsableId,
      echeance: saisie.echeance === undefined ? action.echeance : saisie.echeance,
      priorite: saisie.priorite,
    });
    if (!lu.success) {
      const [champ, messages] = Object.entries(erreursZod(lu.error))[0];
      throw new ErreurMetier(messages[0], champ);
    }
    exiger(peutConvertirAction(profil, compteRendu, lu.data.commission));

    const { id } = await creerActiviteDans(tx, profil, lu.data);
    await tx.actionDecidee.update({ where: { id: action.id }, data: { activiteId: id } });
    await journaliser(
      {
        acteur: profil.id,
        action: "ACTION_REUNION_CONVERTIE",
        cible: action.id,
        details: `activité ${id}`,
      },
      tx,
    );
    return { activiteId: id };
  });
}
