// Lectures communes aux écrans des recettes. Côté serveur seulement.
import { exigerResultat } from "@/components/admin/garde";
import { listerRecettes } from "@/server/budget/actions/recettes";
import type { VueRecette } from "@/server/budget/recettes";
import type { StatutRecette } from "@/server/budget/validation";

/** Le moteur ne lit pas une recette seule : on la cherche dans la liste. */
export async function lireRecette(
  id: string,
  statut?: StatutRecette,
): Promise<VueRecette | null> {
  for (let page = 1; ; page += 1) {
    const { elements, pages } = exigerResultat(
      await listerRecettes({ statut, page, parPage: 100 }),
    );
    const trouvee = elements.find((recette) => recette.id === id);
    if (trouvee) return trouvee;
    if (page >= pages) return null;
  }
}
