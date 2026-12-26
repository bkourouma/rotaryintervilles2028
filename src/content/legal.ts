// Projet de textes légaux, à faire valider par le comité avant la mise en ligne.
// Uniquement ce que le code fait aujourd’hui ; ce qui n’est pas décidé est « à venir ».
import { A_VENIR } from "./commun";
import { evenement } from "./evenement";

export interface Rubrique {
  id: string;
  titre: string;
  paragraphes: string[];
}

export interface Collecte {
  id: string;
  titre: string;
  usage: string;
  donnees: string[];
  facultatif: string[];
}

export const editeur: { terme: string; fait: string }[] = [
  { terme: "Éditeur", fait: `${evenement.organisateur} des ${evenement.nomCourt}` },
  { terme: "Club porteur", fait: evenement.clubPorteur },
  { terme: "Directeur de la publication", fait: A_VENIR },
  { terme: "Hébergeur du site", fait: A_VENIR },
  { terme: "Adresse postale", fait: A_VENIR },
  { terme: "Téléphone et e-mail", fait: A_VENIR },
];

export const rubriquesMentions: Rubrique[] = [
  {
    id: "objet",
    titre: "Objet du site",
    paragraphes: [
      `Ce site présente la ${evenement.nom}, à ${evenement.ville}.`,
      "Les informations qui ne sont pas encore arrêtées sont signalées « à venir ».",
    ],
  },
  {
    id: "visuels",
    titre: "Visuels et caractères",
    paragraphes: [
      "L’emblème de la 45e Réunion est repris de l’affiche officielle. Les illustrations du plan ont été dessinées pour ce site.",
      "La police Special Gothic est utilisée sous licence SIL Open Font License.",
    ],
  },
];

export const collectes: Collecte[] = [
  {
    id: "contact",
    titre: "Formulaire de contact",
    usage: "Pour recevoir votre message et pouvoir vous répondre.",
    donnees: ["Nom", "Prénoms", "E-mail", "Sujet", "Message"],
    facultatif: ["Téléphone"],
  },
  {
    id: "partenariat",
    titre: "Demande de partenariat",
    usage: "Pour étudier votre demande et vous recontacter.",
    donnees: [
      "Organisation",
      "Nom du contact",
      "E-mail",
      "Téléphone",
      "Format qui vous intéresse",
      "Message",
    ],
    facultatif: ["Fonction"],
  },
  {
    id: "inscription",
    titre: "Inscription d’un participant",
    usage: "Pour enregistrer l’inscription, suivre le paiement et préparer votre accueil.",
    donnees: [
      "Nom, prénoms, e-mail et téléphone du payeur",
      "Nom, prénoms, e-mail et téléphone de chaque participant",
      "Qualité et club",
      "Formule choisie",
      "Taille de tee-shirt",
      "Jour d’arrivée et mode de transport",
      "Hébergement prévu, navette et sorties",
    ],
    facultatif: ["Fonction au club", "Restrictions alimentaires", "Accord pour les messages d’information"],
  },
  {
    id: "club",
    titre: "Inscription d’un club",
    usage: "Pour enregistrer l’inscription du club et suivre le paiement.",
    donnees: [
      "Nom du club et ville",
      "Nom, prénoms et fonction du contact",
      "E-mail et téléphone du contact",
    ],
    facultatif: ["Nombre de délégués", "Accord pour les messages d’information"],
  },
];

export const rubriquesConfidentialite: Rubrique[] = [
  {
    id: "destinataire",
    titre: "Qui les reçoit",
    paragraphes: [
      "Le destinataire est le comité d’organisation. Ses membres y accèdent avec un compte personnel.",
    ],
  },
  {
    id: "messages",
    titre: "Messages et désabonnement",
    paragraphes: [
      "Les informations pratiques liées à votre inscription vous sont envoyées dans tous les cas, par e-mail ou par WhatsApp.",
      "Les actualités de l’événement ne sont envoyées qu’avec votre accord, facultatif, donné à l’inscription.",
      "Vous pouvez vous désabonner à tout moment par le lien joint à ces messages. Le site enregistre alors ce qu’il ne doit plus utiliser pour les actualités : votre adresse e-mail si le lien vous est arrivé par e-mail ; votre numéro et, si vous en avez donné une, votre adresse e-mail s’il vous est arrivé par WhatsApp.",
    ],
  },
  {
    id: "brouillon",
    titre: "Brouillon d’inscription",
    paragraphes: [
      "Pendant la saisie, votre brouillon d’inscription est gardé dans la session de votre navigateur, sur votre appareil.",
    ],
  },
  {
    id: "comite",
    titre: "Profils du comité",
    paragraphes: [
      "Les membres du comité publient eux-mêmes leur photo et leur biographie, avec leur nom, leur fonction et leur club. Leur téléphone et leur e-mail ne sont jamais publiés.",
    ],
  },
  {
    id: "paiement",
    titre: "Paiement",
    paragraphes: [
      "Le site enregistre le montant, le statut du paiement et, selon le cas, le moyen utilisé et la référence de la transaction.",
      "Pour un paiement en ligne, votre nom, vos prénoms, votre e-mail, la référence de l’inscription et le montant sont transmis à la plateforme de paiement.",
    ],
  },
  {
    id: "technique",
    titre: "Adresse IP et cookies",
    paragraphes: [
      "Pour limiter les envois abusifs, le site lit votre adresse IP et compte les envois. Ce compte reste en mémoire et n’est pas joint à votre demande.",
      "Le site n’installe ni cookie publicitaire ni cookie de mesure d’audience. Ses cookies servent à la connexion des membres du comité.",
    ],
  },
  {
    id: "duree",
    titre: "Durée de conservation",
    paragraphes: ["La durée de conservation des données n’est pas encore fixée : à venir."],
  },
  {
    id: "droits",
    titre: "Vos droits",
    paragraphes: [
      "Les modalités pour consulter, corriger ou faire supprimer vos données : à venir.",
      "En attendant, vous pouvez adresser votre demande au comité par le formulaire de contact.",
    ],
  },
];
