export interface Pilier {
  numero: number;
  titre: string;
  description: string;
  /** Texte court, quand le détail est déjà dit ailleurs sur la page. */
  resumeCourt?: string;
}

export const piliers: Pilier[] = [
  {
    numero: 1,
    titre: "Agropastoralisme & sécurité alimentaire",
    description:
      "Panels sur la sécurité alimentaire et l’autonomisation des coopératives de femmes et de jeunes.",
  },
  {
    numero: 2,
    titre: "Agroforesterie & action climatique",
    description:
      "Le jeudi, visite d’une parcelle de cacao en agroforesterie et plantation d’arbres d’ombrage par les clubs (250 arbres).",
    // La sortie agroforesterie est décrite dans la section « Cinq jours » de l’accueil.
    resumeCourt: "Des arbres d’ombrage plantés par les clubs, le jeudi.",
  },
  {
    numero: 3,
    titre: "Mines responsables & contenu local",
    description:
      "Panels sur la réhabilitation des sols, la RSE minière et l’employabilité des jeunes.",
  },
  {
    numero: 4,
    titre: "Inclusion jeunesse & Village des Intervilles",
    description:
      "Élèves, étudiants et populations associés : Grande Caravane, campagne de dépistage et Village des Intervilles.",
  },
];

export const santePublique: { titre: string; description: string } = {
  titre: "Santé publique",
  description:
    "Le dépistage et la sensibilisation à l’insuffisance rénale ouvrent les Intervilles le mercredi.",
};
