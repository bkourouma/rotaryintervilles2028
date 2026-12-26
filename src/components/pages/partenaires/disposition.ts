// Taille des vignettes de logos. Module pur.

/** Le nombre total de sponsors fixe la taille des vignettes dans toute la page. */
type Ampleur = "rare" | "moyenne" | "ample";

/** Vignettes d’une liste : selon le nombre, ou réduites pour le rappel de l’accueil. */
export type Disposition = Ampleur | "compacte";

export function ampleurDe(total: number): Ampleur {
  if (total <= 3) return "rare";
  return total <= 8 ? "moyenne" : "ample";
}

/**
 * Nombre de colonnes, le même pour tous les groupes d’une page : aucun sponsor n’a une plaque
 * plus grande que ses pairs. Une vignette seule en fin de groupe garde sa largeur.
 */
export const COLONNES: Record<
  Disposition,
  Record<"telephone" | "tablette" | "ordinateur", number>
> = {
  rare: { telephone: 1, tablette: 2, ordinateur: 3 },
  moyenne: { telephone: 2, tablette: 3, ordinateur: 4 },
  ample: { telephone: 2, tablette: 4, ordinateur: 5 },
  compacte: { telephone: 3, tablette: 4, ordinateur: 6 },
};
