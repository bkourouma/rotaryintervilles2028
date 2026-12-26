// Modèles fournis à l'initialisation. Aucun fait inventé : ce que seul le comité sait
// s'écrit « [à compléter : …] », que le lancement d'une campagne refuse.
import { CANAUX_MESSAGE, type CategorieMessage } from "../constantes";

const SIGNATURE = "Le comité d'organisation";

const message = (...lignes: string[]) =>
  ["Bonjour {{prenom}},", "", ...lignes, "", SIGNATURE].join("\n");

interface ModeleDeBase {
  cle: string;
  nom: string;
  categorie: CategorieMessage;
  objet: string;
  corps: string;
}

const BASES: ModeleDeBase[] = [
  {
    cle: "rappel-paiement",
    nom: "Rappel de paiement",
    categorie: "PRATIQUE",
    objet: "Rappel de paiement : inscription {{reference}}",
    corps: message(
      "Sauf erreur de notre part, le règlement de votre inscription {{reference}} n'est pas encore confirmé.",
      "Montant à régler : {{montantDu}}",
      "Statut : {{statutPaiement}}",
      "",
      "Suivi de votre inscription : {{lienSuivi}}",
      "",
      "Si vous avez déjà réglé, merci de ne pas tenir compte de ce message.",
    ),
  },
  {
    cle: "informations-arrivee",
    nom: "Informations pratiques d'arrivée",
    categorie: "PRATIQUE",
    objet: "Informations pratiques pour votre arrivée",
    corps: message(
      "Voici les informations pratiques pour votre arrivée.",
      "",
      "Accueil : [à compléter : lieu d'accueil]",
      "Horaires : [à compléter : jour et horaires d'accueil]",
      "Accès : [à compléter : accès et transport]",
      "Contact sur place : [à compléter : contact]",
    ),
  },
  {
    cle: "convocation-reunion",
    nom: "Convocation de réunion",
    categorie: "PRATIQUE",
    objet: "Convocation à une réunion",
    corps: message(
      "Vous êtes convié(e) à une réunion.",
      "",
      "Sujet : [à compléter : sujet de la réunion]",
      "Date et heure : [à compléter : date et heure]",
      "Lieu : [à compléter : lieu ou lien de connexion]",
      "Ordre du jour : [à compléter : ordre du jour]",
      "",
      "Merci de confirmer votre présence.",
    ),
  },
  {
    cle: "message-libre",
    nom: "Message libre",
    categorie: "INFORMATION",
    objet: "[à compléter : objet du message]",
    corps: message("[à compléter : votre message]"),
  },
];

export const MODELES_FOURNIS = CANAUX_MESSAGE.flatMap((canal) =>
  BASES.map(({ cle, objet, ...base }) => ({
    ...base,
    canal,
    objet: canal === "EMAIL" ? objet : null,
    origine: `${cle}:${canal}`,
  })),
);
