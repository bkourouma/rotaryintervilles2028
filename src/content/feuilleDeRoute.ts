import { aVenir, type Renseignement } from "./commun";

export interface Etape {
  periode: string;
  titre: string;
  /** Lieu de l’étape, quand il reste à communiquer. */
  lieu?: Renseignement;
}

// Feuille de route publique.
export const feuilleDeRoute: Etape[] = [
  { periode: "décembre 2026", titre: "Atelier de cadrage" },
  {
    periode: "28 janvier 2027",
    titre: "Présentation du programme aux Intervilles de Bouaké",
  },
  {
    periode: "février 2027",
    titre: "Lancement officiel, conférence de presse et campagne de sponsoring",
  },
  { periode: "novembre 2027", titre: "Étape pré-Intervilles", lieu: aVenir() },
  { periode: "février 2028", titre: "Intervilles de Daloa" },
  { periode: "J+15", titre: "Bilan certifié" },
];
