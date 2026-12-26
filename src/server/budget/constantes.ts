// Valeurs des enums du module du budget (identiques à `prisma/schema.prisma`), libellés
// français et clés communes. Module pur, importable côté formulaire.
import { normaliser } from "@/server/admin/recherche";

export const TYPES_RECETTE_PREVUE = [
  "INSCRIPTION",
  "COTISATION_CLUB",
  "SPONSORING",
  "AUTRE",
] as const;
export type TypeRecettePrevue = (typeof TYPES_RECETTE_PREVUE)[number];
export const LIBELLES_TYPE_RECETTE_PREVUE: Record<TypeRecettePrevue, string> = {
  INSCRIPTION: "Inscriptions",
  COTISATION_CLUB: "Cotisations des clubs",
  SPONSORING: "Sponsoring",
  AUTRE: "Autres recettes",
};

/** Identifiant de l'unique ligne de `ExerciceBudget`. */
export const ID_EXERCICE_BUDGET = "exercice";

/** Clé anti-doublon d'une catégorie (`CategorieRecette.cle`) : libellé sans casse ni accents. */
export const cleCategorieRecette = normaliser;

/** Catégories créées par la migration `sponsors_budget`, à l'identique. */
export const CATEGORIES_RECETTE_INITIALES = [
  { id: "don", libelle: "Dons", cle: "dons" },
  { id: "subvention", libelle: "Subventions", cle: "subventions" },
  { id: "vente", libelle: "Ventes", cle: "ventes" },
  { id: "autre", libelle: "Autres", cle: "autres" },
] as const;
