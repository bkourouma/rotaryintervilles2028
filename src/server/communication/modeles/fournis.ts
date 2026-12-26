// Modèles fournis à l'initialisation. Aucun fait inventé : ce que seul le comité sait
// s'écrit « [à compléter : …] », que le lancement d'une campagne refuse.
import { CANAUX_MESSAGE, type CategorieMessage } from "../constantes";

const SIGNATURE = "Le comité d’organisation";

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
    objet: "Rappel de paiement\u00A0: inscription {{reference}}",
    corps: message(
      "Sauf erreur de notre part, le règlement de votre inscription {{reference}} n’est pas encore confirmé.",
      "Montant à régler\u00A0: {{montantDu}}",
      "Statut\u00A0: {{statutPaiement}}",
      "",
      "Suivi de votre inscription\u00A0: {{lienSuivi}}",
      "",
      "Si vous avez déjà réglé, merci de ne pas tenir compte de ce message.",
    ),
  },
  {
    cle: "informations-arrivee",
    nom: "Informations pratiques d’arrivée",
    categorie: "PRATIQUE",
    objet: "Informations pratiques pour votre arrivée",
    corps: message(
      "Voici les informations pratiques pour votre arrivée.",
      "",
      "Accueil\u00A0: [à compléter\u00A0: lieu d’accueil]",
      "Horaires\u00A0: [à compléter\u00A0: jour et horaires d’accueil]",
      "Accès\u00A0: [à compléter\u00A0: accès et transport]",
      "Contact sur place\u00A0: [à compléter\u00A0: contact]",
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
      "Sujet\u00A0: [à compléter\u00A0: sujet de la réunion]",
      "Date et heure\u00A0: [à compléter\u00A0: date et heure]",
      "Lieu\u00A0: [à compléter\u00A0: lieu ou lien de connexion]",
      "Ordre du jour\u00A0: [à compléter\u00A0: ordre du jour]",
      "",
      "Merci de confirmer votre présence.",
    ),
  },
  {
    cle: "message-libre",
    nom: "Message libre",
    categorie: "INFORMATION",
    objet: "[à compléter\u00A0: objet du message]",
    corps: message("[à compléter\u00A0: votre message]"),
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
