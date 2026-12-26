// Faits annoncés après une action sur un paiement ou une inscription.
import { declarerFaits } from "./faits";

export const FAITS_INSCRIPTIONS = declarerFaits("inscriptions", {
  "paiement-valide": {
    type: "succes",
    titre: "Paiement validé",
    detail: "La somme est comptée parmi les encaissements.",
  },
  "paiement-refuse": {
    type: "information",
    titre: "Paiement refusé",
    detail: "Le payeur voit ce refus dans le suivi de son inscription.",
  },
  "paiement-reverifie": {
    type: "information",
    titre: "Paiement revérifié",
    detail: "Son état vient d’être relu auprès du prestataire de paiement.",
  },
  "paiement-reverifie-confirme": {
    type: "succes",
    titre: "Paiement confirmé par le prestataire",
    detail: "La somme est comptée parmi les encaissements.",
  },
  "paiement-reverifie-a-verifier": {
    type: "information",
    titre: "Paiement encaissé, à vérifier",
    detail: "Le prestataire annonce une somme encaissée\u00A0: elle attend maintenant votre décision.",
  },
  "paiement-reverifie-echoue": {
    type: "information",
    titre: "Paiement non abouti",
    detail: "Le prestataire n’annonce aucun encaissement. Le payeur peut recommencer.",
  },
  "paiement-reverifie-en-attente": {
    type: "information",
    titre: "Paiement toujours en attente",
    detail: "Le prestataire n’a pas encore de réponse. Réessayez un peu plus tard.",
  },
  "paiement-deja-traite": {
    type: "information",
    titre: "Ce paiement était déjà traité",
    detail: "Rien n’a été changé. La page montre maintenant son état du moment.",
  },
  "inscription-annulee": {
    type: "information",
    titre: "Inscription annulée",
    detail: "Elle ne peut plus être payée et ne compte plus parmi les inscrits.",
  },
});
