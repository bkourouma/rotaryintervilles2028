// Comptes proposés par les formulaires d'activité : identifiant et nom seulement.
import { exiger, peutCreerActivite, peutEtreAffecte, type Profil } from "../droits";
import { listerProfils } from "../profil";
import type { CommissionId } from "../referentiel";
import type { Personne } from "./vues";

/** Comptes actifs pouvant être responsable ou participant dans la commission, par nom. */
export async function comptesAffectables(
  profil: Profil,
  commission: CommissionId,
): Promise<{ comptes: Personne[] }> {
  exiger(peutCreerActivite(profil, commission));
  const profils = await listerProfils();
  return {
    comptes: profils
      .filter((cible) => peutEtreAffecte(cible, commission))
      .map(({ id, nom }) => ({ id, nom })),
  };
}
