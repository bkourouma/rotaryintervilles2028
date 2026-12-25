import { aVenir, type Renseignement } from "./commun";

export interface ChiffreCle {
  valeur: string;
  libelle: string;
}

export interface PourquoiDaloa {
  code: "ville" | "position" | "agrobusiness" | "accueil" | "cacao";
  titre: string;
  texte: string;
}

export interface EditionPrecedente {
  edition: number | null;
  ville: string;
  periode: string;
}

export interface Contacts {
  telephone: Renseignement;
  email: Renseignement;
  reseauxSociaux: Renseignement;
}

export const evenement = {
  nom: "45e Réunion Intervilles des Clubs Rotary de Côte d’Ivoire",
  nomCourt: "Intervilles de Daloa 2028",
  edition: 45,
  ville: "Daloa",
  surnomVille: "cité des antilopes",
  region: "Haut-Sassandra",
  pays: "Côte d’Ivoire",
  periode: "Février 2028",
  duree: "Cinq jours, du mercredi au dimanche",
  nombreJours: 5,
  datesExactes: aVenir(),
  signature: "L’or brun, au cœur de la cité des antilopes",
  theme: "L’impact au cœur de l’Or Brun",
  accueil: "Nissrê\u00A0! Bienvenue à Daloa",
  clubPorteur: "Rotary Club Abidjan II Plateaux",
  organisateur: "Comité d’organisation",
};

export const chiffresCles: ChiffreCle[] = [
  { valeur: "400", libelle: "délégués attendus" },
  { valeur: "49", libelle: "clubs Rotary en Côte d’Ivoire" },
  { valeur: "5", libelle: "jours" },
];

export const pourquoiDaloa: PourquoiDaloa[] = [
  {
    code: "ville",
    titre: "3e ville de Côte d’Ivoire",
    texte: "Par son poids économique et sa population.",
  },
  {
    code: "position",
    titre: "Une position centrale",
    texte: "Elle facilite la convergence des clubs.",
  },
  {
    code: "agrobusiness",
    titre: "Cap sur l’agro-business",
    texte:
      "Intégrer les acteurs de la chaîne de l’agro-business et créer 3 clubs satellites par centre d’activité.",
  },
  {
    code: "accueil",
    titre: "Une capacité d’accueil",
    texte:
      "1 000 à 1 200 chambres : 13 hôtels haut standing, 27 moyen standing, 26 établissements standards.",
  },
  {
    code: "cacao",
    titre: "Une région cacaoyère",
    texte: "Le Haut-Sassandra fait partie des grandes régions cacaoyères.",
  },
];

export const origineSurnom: string =
  "« Cité des antilopes » renvoie aux Galebawan, les chasseurs d’antilopes, premiers habitants.";

export const editionsPrecedentes: EditionPrecedente[] = [
  { edition: 44, ville: "Bouaké", periode: "janvier 2027" },
  { edition: 43, ville: "Yamoussoukro", periode: "2026" },
  { edition: null, ville: "Korhogo", periode: "2025" },
];

export const contacts: Contacts = {
  telephone: aVenir(),
  email: aVenir(),
  reseauxSociaux: aVenir(),
};
