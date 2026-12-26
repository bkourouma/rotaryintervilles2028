// Toutes les pages d’une liste de dépenses, pour les écrans du budget. Côté serveur.
import { exigerResultat } from "@/components/admin/garde";
import { listerDepenses } from "@/server/projet/actions/budget";

export async function toutesLesDepenses(filtres: {
  commission?: string;
  enAttente?: boolean;
}) {
  const lire = async (page: number) =>
    exigerResultat(await listerDepenses({ ...filtres, page, parPage: 100 }));
  const premiere = await lire(1);
  const depenses = [...premiere.elements];
  for (let page = 2; page <= premiere.pages; page += 1) {
    depenses.push(...(await lire(page)).elements);
  }
  return depenses;
}
