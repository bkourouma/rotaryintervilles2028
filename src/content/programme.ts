import { aVenir, type Renseignement } from "./commun";

export type CodeJour = "mercredi" | "jeudi" | "vendredi" | "samedi" | "dimanche";

export interface Moment {
  activites: string[];
  lieux: string[];
}

export interface JourProgramme {
  code: CodeJour;
  jour: string;
  /** Résumé court du jour, tiré du programme. */
  resume: string;
  journee: Moment;
  soiree: Moment | null;
}

export interface Lieu {
  nom: string;
  usage: string;
}

export const programme: JourProgramme[] = [
  {
    code: "mercredi",
    jour: "Mercredi",
    resume: "Grande Caravane et dépistage",
    journee: {
      activites: [
        "Grande Caravane Rotary en ville (fanfare, camion podium, sensibilisation)",
        "Campagne de dépistage et de sensibilisation sur les maladies rénales",
        "Troupes culturelles",
      ],
      lieux: ["En ville"],
    },
    soiree: null,
  },
  {
    code: "jeudi",
    jour: "Jeudi",
    resume: "Accueil, agroforesterie, cocktail de bienvenue",
    journee: {
      activites: [
        "Arrivée des délégations et remise des kits (sac, t-shirt, livret)",
        "Visite aux autorités",
        "Sortie agroforesterie (environ 2 h : parcelle de cacao, 250 arbres d’ombrage plantés)",
      ],
      lieux: [],
    },
    soiree: {
      activites: ["Cocktail de bienvenue : accueil des délégations, prestations du terroir"],
      lieux: [],
    },
  },
  {
    code: "vendredi",
    jour: "Vendredi",
    resume: "Formations et Dîner Gala",
    journee: {
      activites: [
        "Sessions de formation et de renforcement des capacités des clubs",
        "Déjeuner des formations",
      ],
      lieux: ["Hôtel La Grâce (salles Chêne, Sycomore, Cyprès, Espérance, Palmier)"],
    },
    soiree: {
      activites: [
        "Dîner Gala avec un artiste invité",
        "Distinctions et trophées",
      ],
      lieux: ["Hôtel La Grâce, salle Panoramique"],
    },
  },
  {
    code: "samedi",
    jour: "Samedi",
    resume: "Ouverture, panels, Bogats Beach",
    journee: {
      activites: [
        "Matin : cérémonie d’ouverture et panels (immigration clandestine, néphrotoxicité et pesticides, cause animale)",
        "Après-midi : sortie détente, repas champêtre, festival de grillades, expositions-ventes",
      ],
      lieux: [
        "Salle de plénière de 400 places (lieu à confirmer : mairie ou Université Jean Lorougnon Guédé)",
        "Bogats Beach",
      ],
    },
    soiree: null,
  },
  {
    code: "dimanche",
    jour: "Dimanche",
    resume: "Départ des délégations",
    journee: {
      activites: ["Départ des délégations"],
      lieux: [],
    },
    soiree: null,
  },
];

export const horaires: Renseignement = aVenir();

export const salleDePleniere: Renseignement = {
  valeur: null,
  libelle: "Lieu à confirmer : mairie ou Université Jean Lorougnon Guédé",
};

export const sites: Lieu[] = [
  {
    nom: "Village des Intervilles",
    usage: "Élèves, étudiants et populations associés ; stands proposés aux entreprises partenaires",
  },
  {
    nom: "Hôtel La Grâce",
    usage: "Hôtel officiel : formations, Dîner Gala, hébergement des officiels",
  },
  {
    nom: "Salle de plénière",
    usage: "Cérémonie d’ouverture et panels du samedi (400 places ; mairie ou université, lieu à confirmer)",
  },
  {
    nom: "Bogats Beach",
    usage: "Sortie détente du samedi après-midi : repas champêtre, festival de grillades, expositions-ventes",
  },
];
