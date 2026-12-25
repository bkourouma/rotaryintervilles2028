export type CodeLocalite =
  | "gbetitapea"
  | "vavoua"
  | "daloa"
  | "brizeboua"
  | "issia"
  | "zoukougbeu";

export interface Localite {
  code: CodeLocalite;
  nom: string;
}

export interface SitePatrimoine {
  nom: string;
  description: string;
  localite: CodeLocalite;
}

/** Localités citées par les sites, dans l’ordre du plan (sans valeur géographique). */
export const localites: Localite[] = [
  { code: "gbetitapea", nom: "Gbétitapéa" },
  { code: "vavoua", nom: "Vavoua" },
  { code: "daloa", nom: "Daloa" },
  { code: "brizeboua", nom: "Brizéboua" },
  { code: "issia", nom: "Issia" },
  { code: "zoukougbeu", nom: "Zoukougbeu" },
];

export const patrimoine: SitePatrimoine[] = [
  {
    nom: "Singes sacrés de Gbétitapéa",
    description: "Forêt primaire ; visite 7 j/7.",
    localite: "gbetitapea",
  },
  {
    nom: "Musée Raphaël",
    description: "Musée des amulettes, près de Vavoua.",
    localite: "vavoua",
  },
  {
    nom: "Centre artisanal de Daloa",
    description: "Sculpteurs, bijoutiers, chaussures de Daloa.",
    localite: "daloa",
  },
  {
    nom: "Roche éléphant de Brizéboua",
    description: "À 17 km de Daloa.",
    localite: "brizeboua",
  },
  {
    nom: "Rocher Lotazra, Issia",
    description: "Sanctuaire Notre-Dame de la Délivrance.",
    localite: "issia",
  },
  {
    nom: "Petits danseurs d’Issia",
    description: "Troupe de danse de renommée internationale.",
    localite: "issia",
  },
  {
    nom: "Danse panthère",
    description: "Danse initiatique Nianboua, Zoukougbeu.",
    localite: "zoukougbeu",
  },
  {
    nom: "Tour de ville de Daloa",
    description: "Cathédrale, grande mosquée, université, artisanat.",
    localite: "daloa",
  },
];

export const circuitsDecouverte: string =
  "Des circuits sont prévus, notamment vers Gbétitapéa et le centre artisanal.";
