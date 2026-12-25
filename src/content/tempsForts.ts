import type { CodeJour } from "./programme";

export interface TempsFort {
  titre: string;
  jour: CodeJour;
  description: string;
}

export const tempsForts: TempsFort[] = [
  {
    titre: "Grande Caravane Rotary",
    jour: "mercredi",
    description: "Fanfare, camion podium et sensibilisation en ville.",
  },
  {
    titre: "Campagne de dépistage",
    jour: "mercredi",
    description: "Dépistage et sensibilisation sur les maladies rénales.",
  },
  {
    titre: "Sortie agroforesterie",
    jour: "jeudi",
    description:
      "Environ 2 h : visite d’une parcelle de cacao et plantation de 250 arbres d’ombrage.",
  },
  {
    titre: "Cocktail de bienvenue",
    jour: "jeudi",
    description: "Accueil des délégations, prestations du terroir.",
  },
  {
    titre: "Dîner Gala",
    jour: "vendredi",
    description:
      "Avec un artiste invité, salle Panoramique de La Grâce ; distinctions et trophées.",
  },
  {
    titre: "Cérémonie d’ouverture et panels",
    jour: "samedi",
    description:
      "Immigration clandestine, néphrotoxicité et pesticides, cause animale.",
  },
  {
    titre: "Sortie détente à Bogats Beach",
    jour: "samedi",
    description: "Repas champêtre, festival de grillades, expositions-ventes.",
  },
];
