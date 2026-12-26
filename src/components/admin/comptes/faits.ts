// Faits annoncés après une action sur un compte du comité.
import { declarerFaits } from "../faits";

export const FAITS_COMPTES = declarerFaits("comptes", {
  "compte-cree": {
    type: "succes",
    titre: "Compte créé",
    detail:
      "Transmettez le mot de passe à son titulaire par un moyen sûr et invitez-le à le changer dès sa première connexion.",
  },
  "compte-desactive": {
    type: "information",
    titre: "Compte désactivé",
    detail: "Ses sessions ouvertes sont coupées. Ses décisions passées restent dans l’historique.",
  },
  "compte-reactive": {
    type: "succes",
    titre: "Compte réactivé",
    detail: "Son titulaire peut de nouveau se connecter.",
  },
  "mot-de-passe-reinitialise": {
    type: "succes",
    titre: "Mot de passe réinitialisé",
    detail:
      "Les sessions ouvertes de ce compte sont coupées. Transmettez le nouveau mot de passe par un moyen sûr.",
  },
  "mot-de-passe-change": {
    type: "succes",
    titre: "Mot de passe changé",
    detail: "Vos autres sessions sont coupées\u202F; celle-ci reste ouverte.",
  },
});
