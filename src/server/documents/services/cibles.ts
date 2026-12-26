// Cibles d'un lien : activité, compte rendu ou dépense, avec les droits du module projet.
import {
  CHAMPS_DROITS_ACTIVITE,
  CHAMPS_DROITS_COMPTE_RENDU,
  CHAMPS_DROITS_DEPENSE,
  exigerVisible,
  peutVoirActivite,
  peutVoirCompteRendu,
  peutVoirDepense,
  type ParentPieceDroits,
  type Profil,
} from "@/server/projet/droits";

import type { TypeCible } from "../validation/documents";
import { MESSAGES_DOCUMENT, type Tx } from "./commun";

type Client = Pick<Tx, "activite" | "compteRendu" | "depense">;

export const COLONNE_CIBLE = {
  activite: "activiteId",
  compteRendu: "compteRenduId",
  depense: "depenseId",
} as const satisfies Record<TypeCible, string>;

async function charger(client: Client, type: TypeCible, id: string) {
  switch (type) {
    case "activite": {
      const activite = await client.activite.findUnique({
        where: { id },
        select: { titre: true, ...CHAMPS_DROITS_ACTIVITE },
      });
      return activite && { titre: activite.titre, parent: { activite } };
    }
    case "compteRendu": {
      const compteRendu = await client.compteRendu.findUnique({
        where: { id },
        select: { titre: true, ...CHAMPS_DROITS_COMPTE_RENDU },
      });
      return compteRendu && { titre: compteRendu.titre, parent: { compteRendu } };
    }
    case "depense": {
      const depense = await client.depense.findUnique({
        where: { id },
        select: { libelle: true, ...CHAMPS_DROITS_DEPENSE },
      });
      return depense && { titre: depense.libelle, parent: { depense } };
    }
  }
}

function voitCible(
  profil: Profil,
  { activite, compteRendu, depense }: ParentPieceDroits,
): boolean {
  if (activite) return peutVoirActivite(profil, activite);
  if (compteRendu) return peutVoirCompteRendu(profil, compteRendu);
  return depense ? peutVoirDepense(profil, depense) : false;
}

/** Cible relue en base, ou `null` si elle n'existe pas ou que le compte ne la voit pas. */
export async function cibleVisible(client: Client, profil: Profil, type: TypeCible, id: string) {
  const cible = await charger(client, type, id);
  return cible && voitCible(profil, cible.parent) ? cible : null;
}

/** Comme `cibleVisible`, mais refuse par « introuvable », qu'elle existe ou non. */
export async function exigerCible(
  client: Client,
  profil: Profil,
  type: TypeCible,
  id: string,
) {
  return exigerVisible(
    await cibleVisible(client, profil, type, id),
    () => true,
    MESSAGES_DOCUMENT.CIBLE_INTROUVABLE,
  );
}
