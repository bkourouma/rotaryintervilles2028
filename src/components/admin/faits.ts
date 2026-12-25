// Textes des résultats annoncés après une action. Liste fermée : pour ajouter un résultat,
// ajouter une entrée ici. La preuve que l’action a eu lieu est dans `temoin.ts`.
import type { TypeBandeau } from "@/components/ui/Bandeau";

export interface Fait {
  type: Exclude<TypeBandeau, "erreur">;
  titre: string;
  detail: string;
}

const DEFINITIONS = {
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
} as const satisfies Record<string, Fait>;

export type CodeFait = keyof typeof DEFINITIONS;
export const FAITS: Readonly<Record<CodeFait, Fait>> = DEFINITIONS;
