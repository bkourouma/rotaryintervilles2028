export interface Cause {
  activite: string;
  volet: string;
  causesRI: string[];
}

export const causes: Cause[] = [
  {
    activite: "Dépistage de masse",
    volet: "Insuffisance rénale",
    causesRI: ["Prévention et traitement des maladies"],
  },
  {
    activite: "Colloque néphrotoxicité",
    volet: "Pesticides et santé rénale",
    causesRI: ["Prévention et traitement des maladies", "Environnement"],
  },
  {
    activite: "Vigilance polio",
    volet: "Santé publique",
    causesRI: ["Prévention et traitement des maladies"],
  },
  {
    activite: "Marche de l’antilope",
    volet: "Mobilisation",
    causesRI: ["Environnement"],
  },
  {
    activite: "Lutte contre l’immigration clandestine",
    volet: "Sensibilisation",
    causesRI: ["Construction de la paix et prévention des conflits"],
  },
  {
    activite: "Protection de la cause animale",
    volet: "Campagne",
    causesRI: ["Environnement"],
  },
];

export const actionInteretPublic: { titre: string; description: string } = {
  titre: "Action d’intérêt public",
  description:
    "Grande campagne de dépistage et de sensibilisation sur les maladies rénales, le mercredi, lancée après la Grande Caravane Rotary en ville.",
};

export const commissionScientifique: string[] = [
  "Lutte contre l’immigration clandestine",
  "Colloque néphrotoxicité (session d’information sur les pesticides mal utilisés)",
  "Campagne de protection de la cause animale",
  "Sessions de formation et de renforcement des capacités des clubs",
];
