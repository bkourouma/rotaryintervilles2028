// Valeurs des enums du module (identiques à `prisma/schema.prisma`) et libellés
// français. Module pur, importable côté formulaire.

export const CANAUX_MESSAGE = ["EMAIL", "WHATSAPP"] as const;
export type CanalMessage = (typeof CANAUX_MESSAGE)[number];
export const LIBELLES_CANAL_MESSAGE: Record<CanalMessage, string> = {
  EMAIL: "E-mail",
  WHATSAPP: "WhatsApp",
};

export const MODES_WHATSAPP = ["LIEN", "API"] as const;
export type ModeWhatsApp = (typeof MODES_WHATSAPP)[number];
export const LIBELLES_MODE_WHATSAPP: Record<ModeWhatsApp, string> = {
  LIEN: "Par lien, depuis votre WhatsApp",
  API: "Envoi automatique",
};

export const CATEGORIES_MESSAGE = ["PRATIQUE", "INFORMATION"] as const;
export type CategorieMessage = (typeof CATEGORIES_MESSAGE)[number];
export const LIBELLES_CATEGORIE_MESSAGE: Record<CategorieMessage, string> = {
  PRATIQUE: "Message pratique",
  INFORMATION: "Message d’information",
};

export const TYPES_CIBLE = ["INSCRITS", "CLUBS", "COMITE"] as const;
export type TypeCible = (typeof TYPES_CIBLE)[number];
export const LIBELLES_TYPE_CIBLE: Record<TypeCible, string> = {
  INSCRITS: "Inscrits",
  CLUBS: "Clubs inscrits",
  COMITE: "Membres du comité",
};

export const STATUTS_CAMPAGNE = [
  "BROUILLON",
  "PLANIFIEE",
  "EN_COURS",
  "TERMINEE",
  "ANNULEE",
] as const;
export type StatutCampagne = (typeof STATUTS_CAMPAGNE)[number];
export const LIBELLES_STATUT_CAMPAGNE: Record<StatutCampagne, string> = {
  BROUILLON: "Brouillon",
  PLANIFIEE: "Planifiée",
  EN_COURS: "En cours d’envoi",
  TERMINEE: "Terminée",
  ANNULEE: "Annulée",
};

export const STATUTS_DESTINATAIRE = [
  "EN_ATTENTE",
  "ENVOYE",
  "ECHEC",
  "ECARTE",
  "A_ENVOYER",
  "MARQUE_ENVOYE",
  "ANNULE",
] as const;
export type StatutDestinataire = (typeof STATUTS_DESTINATAIRE)[number];
export const LIBELLES_STATUT_DESTINATAIRE: Record<StatutDestinataire, string> = {
  EN_ATTENTE: "En attente",
  ENVOYE: "Envoyé",
  ECHEC: "Échec",
  ECARTE: "Écarté",
  A_ENVOYER: "À envoyer",
  MARQUE_ENVOYE: "Marqué comme envoyé",
  ANNULE: "Annulé",
};

export const MOTIFS_ECART = [
  "SANS_ACCORD",
  "DESABONNE",
  "CONTACT_MANQUANT",
  "CONTACT_INVALIDE",
  "DOUBLON",
  "DONNEE_MANQUANTE",
  "COMPTE_DESACTIVE",
] as const;
export type MotifEcart = (typeof MOTIFS_ECART)[number];
export const LIBELLES_MOTIF_ECART: Record<MotifEcart, string> = {
  SANS_ACCORD: "N'a pas donné son accord",
  DESABONNE: "Désabonné",
  CONTACT_MANQUANT: "E-mail ou téléphone manquant",
  CONTACT_INVALIDE: "E-mail ou téléphone invalide",
  DOUBLON: "Doublon",
  DONNEE_MANQUANTE: "Donnée du message manquante",
  COMPTE_DESACTIVE: "Compte du comité désactivé",
};

/**
 * Code de `erreur` d'une ligne en `ECHEC` signalée injoignable (WhatsApp par lien).
 * L'écran affiche le libellé à la place de « Échec ».
 */
export const NUMERO_INJOIGNABLE = "NUMERO_INJOIGNABLE";
export const LIBELLE_NUMERO_INJOIGNABLE = "Numéro injoignable sur WhatsApp";

export const STATUTS_LIVRAISON = ["ENVOYE", "DISTRIBUE", "LU", "ECHEC"] as const;
export type StatutLivraison = (typeof STATUTS_LIVRAISON)[number];
export const LIBELLES_STATUT_LIVRAISON: Record<StatutLivraison, string> = {
  ENVOYE: "Envoyé",
  DISTRIBUE: "Distribué",
  LU: "Lu",
  ECHEC: "Échec",
};
