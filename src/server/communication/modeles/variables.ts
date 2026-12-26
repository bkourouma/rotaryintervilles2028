// Variables d'un message et libellés français. Module pur, importable côté formulaire.

/** Variables admises dans un message, écrites entre doubles accolades : `{{prenom}}`. */
export const VARIABLES_MESSAGE = [
  "prenom",
  "nom",
  "reference",
  "formule",
  "montantDu",
  "statutPaiement",
  "club",
  "lienSuivi",
  "lienDesabonnement",
] as const;
export type VariableMessage = (typeof VARIABLES_MESSAGE)[number];
export const LIBELLES_VARIABLE_MESSAGE: Record<VariableMessage, string> = {
  prenom: "Prénom",
  nom: "Nom",
  reference: "Référence",
  formule: "Formule",
  montantDu: "Montant dû",
  statutPaiement: "Statut du paiement",
  club: "Club",
  lienSuivi: "Lien de suivi de l'inscription",
  lienDesabonnement: "Lien de désabonnement",
};
