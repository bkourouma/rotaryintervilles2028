// Contreparties proposées par format : uniquement des libellés du contenu publié
// (`src/content/partenariat.ts`). Module pur.
import { argumentsPartenariat, formatsPartenariat } from "@/content/partenariat";
import type { FormatInteret } from "@/server/validation/constantes";

export function contrepartiesTypes(format: FormatInteret): string[] {
  // « Autre » : sa description invite à proposer, ce n'est pas une contrepartie.
  if (format === "AUTRE") return [];
  const description = formatsPartenariat.find(({ code }) => code === format)?.description;
  const visibilite =
    format === "PARTENARIAT_EVENEMENT"
      ? (argumentsPartenariat.find(({ titre }) => titre === "Visibilité")?.points ?? [])
      : [];
  return [...(description ? [description] : []), ...visibilite];
}
