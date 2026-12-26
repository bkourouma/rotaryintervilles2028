export const MESSAGES_CAMPAGNE = {
  INTROUVABLE: "Campagne introuvable.",
  DESTINATAIRE_INTROUVABLE: "Destinataire introuvable.",
  MODELE_INTROUVABLE: "Modèle introuvable.",
  CHAMP_OBLIGATOIRE: "Ce champ est obligatoire.",
  PAS_BROUILLON: "Cette campagne n’est plus un brouillon.",
  A_COMPLETER: "Le texte contient encore un passage «\u00A0[à compléter\u00A0». Complétez-le avant l’envoi.",
  VARIABLES_INCONNUES: "Variables inconnues dans le message\u00A0: ",
  AUCUN_DESTINATAIRE: "Aucun destinataire ne peut recevoir ce message.",
  SMTP_NON_CONFIGURE: "Envoi impossible\u00A0: compte d’envoi non configuré.",
  WHATSAPP_API_INDISPONIBLE:
    "L’envoi automatique WhatsApp n’est pas configuré. Choisissez l’envoi par lien.",
  MODELE_META_MANQUANT:
    "Renseignez le nom et la langue du modèle approuvé par Meta pour l’envoi automatique.",
  LIEN_DESABONNEMENT_META:
    "Un message d’information envoyé automatiquement par WhatsApp doit contenir " +
    "{{lienDesabonnement}} dans son texte\u00A0: Meta ne transmet que les variables du modèle approuvé.",
  DATE_PASSEE: "Choisissez une date future.",
  NON_ANNULABLE: "Cette campagne est terminée ou déjà annulée.",
  REPRISE_IMPOSSIBLE: "Les échecs de cette campagne ne peuvent pas être repris.",
  PAS_PAR_LIEN: "Cette campagne n’est pas envoyée par lien WhatsApp.",
  NON_A_ENVOYER: "Ce message n’est plus à envoyer.",
  APERCU_PERIME:
    "Les destinataires ou le texte ont changé depuis l’aperçu. Vérifiez l’aperçu avant de confirmer.",
  INFORMATION_VERS_PRATIQUE:
    "Une campagne d’information ne peut pas devenir un message pratique. Créez une nouvelle campagne.",
  DEJA_MARQUE_ENVOYE: "Déjà marqué comme envoyé par un autre membre.",
  DEJA_INJOIGNABLE: "Ce numéro a déjà été marqué injoignable sur WhatsApp.",
  DESABONNE: "Cette personne s’est désabonnée\u00A0: le message ne doit plus lui être envoyé.",
  COMPTE_DESACTIVE:
    "Le compte de cette personne est désactivé\u00A0: le message ne doit plus lui être envoyé.",
  PAIEMENT_PLUS_ATTENDU:
    "Le paiement de cette inscription n’est plus en attente\u00A0: ce message ne doit pas partir.",
  AUTEUR_SANS_DROIT: "Envoi planifié annulé\u00A0: son auteur n’a plus le droit d’écrire à cette cible.",
  TROP_D_ESSAIS: "Trop d’essais ont été demandés. Veuillez patienter quelques minutes.",
  NUMERO_ESSAI_MANQUANT: "Renseignez votre numéro WhatsApp dans votre profil pour faire un essai.",
  ESSAI_ECHEC: "L’essai n’a pas pu être envoyé.",
  ESSAI_DONNEE_MANQUANTE: "Une variable du message ne peut pas être remplie.",
} as const;
