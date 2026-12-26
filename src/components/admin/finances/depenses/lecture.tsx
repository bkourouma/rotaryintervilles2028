// Lectures communes aux pages de dépenses, et l’état « introuvable ».
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerResultat, sessionRefusee } from "@/components/admin/garde";
import { Capsule } from "@/components/ui/Capsule";
import { detailDepense, syntheseBudget } from "@/server/projet/actions/budget";
import type {
  BudgetCommission,
  VueDepense,
} from "@/server/projet/budget/lectures";

import { CHEMIN_DEPENSES, estIdentifiant } from "./logique";

/** La dépense, ou `null` si elle n’existe pas (ou n’est pas visible). */
export async function lireDepense(id: string): Promise<VueDepense | null> {
  if (!estIdentifiant(id)) return null;
  const resultat = await detailDepense(id);
  if (resultat.ok) return resultat;
  if (sessionRefusee(resultat)) return exigerResultat(resultat);
  if (resultat.erreurs._global?.includes("Dépense introuvable.")) return null;
  return exigerResultat(resultat);
}

/** Lignes proposées à la saisie : celles des commissions où le compte peut saisir. */
export async function lireLignes(ligneActuelle?: string) {
  const { commissions } = exigerResultat(await syntheseBudget());
  const ouvertes: BudgetCommission[] = commissions.filter(
    ({ droits }) => droits.saisirDepense,
  );
  const groupes = commissions
    .map((commission) => ({
      nom: commission.nom,
      lignes: commission.lignes
        .filter(
          ({ id }) => commission.droits.saisirDepense || id === ligneActuelle,
        )
        .map(({ id, libelle }) => ({ id, libelle })),
    }))
    .filter(({ lignes }) => lignes.length > 0);
  return { commissions, ouvertes, groupes };
}

export function DepenseIntrouvable() {
  // Le bandeau reste : une action refusée sur une dépense disparue arrive ici.
  return (
    <>
      <EtatVide
        niveau={1}
        titre="Dépense introuvable"
        actions={<Capsule href={CHEMIN_DEPENSES}>Voir les dépenses</Capsule>}
      >
        Cette dépense n’existe pas ou a été supprimée.
      </EtatVide>
      <BandeauResultat />
    </>
  );
}
