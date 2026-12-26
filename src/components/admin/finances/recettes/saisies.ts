// Champs de la saisie d’une recette, avec les choix lus au serveur. Côté serveur seulement.
import { exigerResultat } from "@/components/admin/garde";
import { lireParametresBudget } from "@/server/budget/actions/parametres";
import { lireCompteRenduFinancier } from "@/server/budget/actions/rapports";
import type { VueRecette } from "@/server/budget/recettes";
import { rechercherDocuments } from "@/server/documents/actions/lectures";
import { aujourdhui } from "@/server/projet/dates";

import type { SaisieChamp } from "./Formulaire";
import {
  optionsCategories,
  optionsDocuments,
  optionsRemboursement,
  propositionRemboursement,
} from "./logique";

const DOCUMENTS_PROPOSES = 100;

/**
 * `recette` : à modifier. `depense` : identifiant d’une dépense à rembourser, venu d’une
 * alerte. `categories` vaut 0 quand aucune catégorie n’est en service.
 */
export async function saisiesRecette({
  recette,
  depense,
}: { recette?: VueRecette; depense?: string } = {}) {
  const parametres = exigerResultat(await lireParametresBudget());
  const { compteRendu } = exigerResultat(await lireCompteRenduFinancier());
  // Les plus récemment modifiés d’abord : l’ordre par défaut du moteur.
  const { elements: documents, total } = exigerResultat(
    await rechercherDocuments({ parPage: DOCUMENTS_PROPOSES }),
  );
  const aRembourser = compteRendu.payeesPuisAnnulees.depenses;
  const visee = aRembourser.find((d) => d.depenseId === depense);
  const proposition = visee ? propositionRemboursement(visee) : null;

  const categories = optionsCategories(
    parametres.categories,
    recette?.categorieId,
  );
  const remboursables = optionsRemboursement(
    aRembourser,
    recette?.depenseRemboursee,
  );
  // Un justificatif que ce compte ne voit pas reste en place : pas de liste pour l’écraser.
  const justificatifMasque =
    recette?.aJustificatif === true && recette.documentId === null;

  const saisies: SaisieChamp[] = [
    {
      nom: "categorieId",
      label: "Catégorie",
      options: categories,
      initiale: recette?.categorieId,
      required: true,
    },
    {
      nom: "libelle",
      label: "Libellé",
      aide: "Tout le comité le lit\u00A0: n’écrivez pas le nom d’une entreprise sponsor.",
      initiale: recette?.libelle ?? proposition?.libelle,
      required: true,
    },
    {
      nom: "montantFcfa",
      label: "Montant (FCFA)",
      inputMode: "numeric",
      initiale: recette ? String(recette.montantFcfa) : proposition?.montantFcfa,
      required: true,
    },
    {
      nom: "date",
      label: "Date d’encaissement",
      type: "date",
      max: aujourdhui(),
      initiale: recette?.date,
      required: true,
    },
  ];
  if (!justificatifMasque) {
    saisies.push({
      nom: "documentId",
      label: "Justificatif (facultatif)",
      aide:
        total > DOCUMENTS_PROPOSES
          ? `Un document déjà déposé dans « Documents ». Les ${DOCUMENTS_PROPOSES} documents modifiés le plus récemment sont proposés.`
          : "Un document déjà déposé dans « Documents ».",
      options: optionsDocuments(documents, recette?.documentId),
      invite: "Aucun",
      initiale: recette?.documentId ?? undefined,
    });
  }
  if (remboursables.length > 0) {
    saisies.push({
      nom: "depenseRembourseeId",
      label: "Remboursement d’une dépense annulée (facultatif)",
      aide: "Seulement si cet argent rembourse une dépense payée puis annulée.",
      options: remboursables,
      invite: "Ce n’est pas un remboursement",
      initiale:
        recette?.depenseRemboursee?.id ?? proposition?.depenseRembourseeId,
    });
  }
  return { saisies, categories: categories.length };
}
