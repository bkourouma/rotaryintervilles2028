export type CodeFormatPartenariat =
  | "PARTENARIAT_EVENEMENT"
  | "TABLE_HONNEUR"
  | "STAND_VILLAGE"
  | "SOUTIEN_ACTION_INTERET_PUBLIC"
  | "AUTRE";

export interface FormatPartenariat {
  code: CodeFormatPartenariat;
  libelle: string;
  description: string;
  /** Phrase de présentation de la page partenaires. */
  presentation: string;
}

// Aucun prix : les formats sont présentés sans tarif, sur demande.
export const formatsPartenariat: FormatPartenariat[] = [
  {
    code: "PARTENARIAT_EVENEMENT",
    libelle: "Partenariat de l’événement",
    description: "Associer votre organisation à l’événement.",
    presentation: "Associez votre organisation à l’ensemble des Intervilles, cinq jours à Daloa.",
  },
  {
    code: "TABLE_HONNEUR",
    libelle: "Table d’honneur au Dîner Gala",
    description: "Table d’honneur au Dîner Gala : 8 places.",
    presentation: "Huit places au Dîner Gala du vendredi, salle Panoramique de l’Hôtel La Grâce.",
  },
  {
    code: "STAND_VILLAGE",
    libelle: "Stand au Village des Intervilles",
    description: "Un stand au Village des Intervilles.",
    presentation: "Un stand au Village des Intervilles, auquel élèves, étudiants et habitants sont associés.",
  },
  {
    code: "SOUTIEN_ACTION_INTERET_PUBLIC",
    libelle: "Soutien à l’action d’intérêt public",
    description: "Soutien à l’action d’intérêt public : santé, filières cacao et bois.",
    presentation: "Appuyez l’action d’intérêt public : santé, filières cacao et bois.",
  },
  {
    code: "AUTRE",
    libelle: "Autre",
    description: "Une autre forme de partenariat, à proposer via le formulaire.",
    presentation: "Vous imaginez une autre forme de partenariat ? Proposez-la.",
  },
];

export const argumentsPartenariat: { titre: string; points: string[]; detail?: string }[] = [
  {
    titre: "Audience",
    points: [
      "400 délégués attendus",
      "49 clubs Rotary en Côte d’Ivoire",
      "5 jours",
      "Décideurs de tout le pays",
    ],
  },
  {
    titre: "Visibilité",
    points: [
      "Village des Intervilles, Grande Caravane, Dîner Gala",
      "Signalétique",
      "Médias nationaux et locaux",
      "Couverture photo et vidéo",
      "Live sur les réseaux sociaux",
    ],
  },
  {
    titre: "Impact",
    points: [
      "Dépistage des maladies rénales",
      "Agroforesterie",
      "Jeunesse",
    ],
  },
  {
    titre: "Transparence",
    points: ["Comptes certifiés"],
    detail:
      "Un commissariat aux comptes indépendant contrôle les encaissements et les décaissements. Les comptes sont certifiés quinze jours après les Intervilles.",
  },
];

export const mentionSurDemande: string =
  "Tous les formats sont proposés sur demande, via le formulaire.";
