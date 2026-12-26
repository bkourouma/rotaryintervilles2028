import { aVenir, type Renseignement } from "./commun";

export type CodeJour = "mercredi" | "jeudi" | "vendredi" | "samedi" | "dimanche";

/** Une activité du programme : la seule saisie de ses faits, telle qu’elle s’affiche. */
export interface Etape {
  titre: string;
  detail?: string;
  /** Moment dans la journée, quand le programme le précise. */
  moment?: string;
  lieu?: string;
}

export interface Moment {
  etapes: Etape[];
}

export interface JourProgramme {
  code: CodeJour;
  jour: string;
  /** Résumé court du jour, tiré du programme. */
  resume: string;
  /** Le même résumé, sur une ligne de téléphone. */
  enBref: string;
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
    enBref: "Grande Caravane et dépistage",
    journee: {
      etapes: [
        {
          titre: "Grande Caravane Rotary",
          detail: "En ville : fanfare, camion podium, sensibilisation.",
        },
        {
          titre: "Campagne de dépistage",
          detail: "Dépistage et sensibilisation sur les maladies rénales, après la Grande Caravane.",
        },
        { titre: "Troupes culturelles" },
      ],
    },
    soiree: null,
  },
  {
    code: "jeudi",
    jour: "Jeudi",
    resume: "Accueil, agroforesterie, cocktail de bienvenue",
    enBref: "Accueil, agroforesterie, cocktail",
    journee: {
      etapes: [
        {
          titre: "Arrivée des délégations",
          detail: "Remise des kits : sac, t-shirt, livret.",
        },
        { titre: "Visite aux autorités" },
        {
          titre: "Sortie agroforesterie",
          detail: "Environ 2 h dans une parcelle de cacao : 250 arbres d’ombrage plantés.",
        },
      ],
    },
    soiree: {
      etapes: [
        {
          titre: "Cocktail de bienvenue",
          detail: "Accueil des délégations, prestations du terroir.",
        },
      ],
    },
  },
  {
    code: "vendredi",
    jour: "Vendredi",
    resume: "Formations et Dîner Gala",
    enBref: "Formations et Dîner Gala",
    journee: {
      etapes: [
        {
          titre: "Sessions de formation",
          detail: "Formation et renforcement des capacités des clubs.",
          lieu: "Hôtel La Grâce, salles Chêne, Sycomore, Cyprès, Espérance et Palmier",
        },
        { titre: "Déjeuner des formations" },
      ],
    },
    soiree: {
      etapes: [
        {
          titre: "Dîner Gala",
          detail: "Avec un artiste invité. Distinctions et trophées.",
          lieu: "Hôtel La Grâce, salle Panoramique",
        },
      ],
    },
  },
  {
    code: "samedi",
    jour: "Samedi",
    resume: "Ouverture, panels, Bogats Beach",
    enBref: "Ouverture, panels, Bogats Beach",
    journee: {
      etapes: [
        {
          moment: "Matin",
          titre: "Cérémonie d’ouverture et panels",
          detail: "Immigration clandestine, néphrotoxicité et pesticides, cause animale.",
          lieu: "Salle de plénière de 400 places",
        },
        {
          moment: "Après-midi",
          titre: "Sortie détente à Bogats Beach",
          detail: "Repas champêtre, festival de grillades, expositions-ventes.",
        },
      ],
    },
    soiree: null,
  },
  {
    code: "dimanche",
    jour: "Dimanche",
    resume: "Départ des délégations",
    enBref: "Départ des délégations",
    journee: {
      etapes: [{ titre: "Départ des délégations" }],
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
