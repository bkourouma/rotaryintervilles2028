import { aVenir, type Renseignement } from "./commun";

export type CodeFormule = "PACK_GALA" | "PACK_DEJEUNERS" | "SIMPLE" | "ROTARACT";

export interface Formule {
  code: CodeFormule;
  libelle: string;
  tarifFcfa: number;
  inclusions: string[];
  remarque?: string;
}

export const formules: readonly Formule[] = [
  {
    code: "PACK_GALA",
    libelle: "Pack complet",
    tarifFcfa: 70_000,
    inclusions: ["Inscription", "Déjeuners", "Dîner Gala"],
  },
  {
    code: "PACK_DEJEUNERS",
    libelle: "Pack sans dîner",
    tarifFcfa: 40_000,
    inclusions: ["Inscription", "Déjeuners"],
    remarque: "Sans Dîner Gala",
  },
  {
    code: "SIMPLE",
    libelle: "Inscription simple",
    tarifFcfa: 25_000,
    inclusions: ["Inscription"],
    remarque: "Ne donne droit ni aux repas ni au dîner",
  },
  {
    code: "ROTARACT",
    libelle: "Rotaractien",
    tarifFcfa: 25_000,
    inclusions: ["Inscription Rotaractien"],
  },
];

export const inclusionsCommunes: string[] = [
  "Kit participant (sac, t-shirt, livret)",
  "Badge",
];

// Cotisation à taux unique par club.
export const COTISATION_CLUB_FCFA = 200_000;

export const MOYENS_PAIEMENT =
  "Mobile Money (Orange Money, MTN, Moov, Wave) et carte bancaire, via une plateforme de paiement sécurisée";

export const listeClubs: Renseignement<string[]> = aVenir<string[]>();
