// Faits annoncés après une action des écrans du budget et des dépenses.
import { declarerFaits } from "@/components/admin/faits";
import { accorder } from "@/components/admin/format";

export const FAITS_FINANCES = declarerFaits("finances", {
  "action-refusee": (messages: string) => ({
    type: "erreur",
    titre: "L’action n’a pas été faite",
    detail: messages,
  }),
  "depense-enregistree": {
    type: "succes",
    titre: "Dépense enregistrée",
    detail: "Elle attend son approbation. Vous pouvez y joindre un justificatif ci-dessous.",
  },
  "depense-inchangee": {
    type: "information",
    titre: "Rien n’a changé",
    detail: "La dépense est restée identique\u00A0: les approbations sont conservées.",
  },
  "depense-modifiee": {
    type: "succes",
    titre: "Dépense modifiée",
    detail: "Les approbations en cours ont été annulées s’il y en avait.",
  },
  "depense-changee": {
    type: "erreur",
    titre: "La dépense a changé",
    detail:
      "Elle a été modifiée depuis son affichage\u00A0: rien n’a été approuvé. Relisez-la, puis approuvez à nouveau.",
  },
  "depense-approuvee": {
    type: "succes",
    titre: "Dépense approuvée",
    detail: "Elle peut maintenant être marquée payée.",
  },
  "premiere-approbation": {
    type: "succes",
    titre: "Première approbation enregistrée",
    detail:
      "Le montant dépasse le seuil\u00A0: un administrateur différent doit encore l’approuver.",
  },
  "depense-payee": {
    type: "succes",
    titre: "Dépense marquée payée",
    detail: "Le paiement est enregistré.",
  },
  "depense-annulee": {
    type: "succes",
    titre: "Dépense annulée",
    detail: "Elle reste consultable et ne compte plus dans les totaux.",
  },
  "depense-supprimee": {
    type: "succes",
    titre: "Dépense supprimée",
    detail: "Elle a été retirée de la liste et des totaux.",
  },
  "justificatif-retire": {
    type: "succes",
    titre: "Justificatif retiré",
    detail: "Les approbations en cours ont été annulées s’il y en avait.",
  },
  "justificatif-ajoute": {
    type: "succes",
    titre: "Justificatif ajouté",
    detail: "Il est joint à la dépense.",
  },
  "justificatif-introuvable": {
    type: "erreur",
    titre: "Justificatif introuvable",
    detail: "Vérifiez la liste des justificatifs, puis recommencez au besoin.",
  },
  "import-termine": (creees: number, ignorees: number) => ({
    type: "succes",
    titre: "Import terminé",
    detail: `${accorder(creees, "ligne créée", "lignes créées")}\u00A0; ${accorder(ignorees, "ligne déjà enregistrée, inchangée", "lignes déjà enregistrées, inchangées")}.`,
  }),
  "ligne-ajoutee": {
    type: "succes",
    titre: "Ligne ajoutée",
    detail: "Les totaux sont à jour.",
  },
  "ligne-modifiee": {
    type: "succes",
    titre: "Ligne modifiée",
    detail: "Les totaux sont à jour.",
  },
  "ligne-supprimee": {
    type: "succes",
    titre: "Ligne supprimée",
    detail: "Elle ne compte plus dans le montant prévu.",
  },
  "seuil-enregistre": (seuilFcfa: number | null) => ({
    type: "succes",
    titre: "Seuil enregistré",
    detail:
      seuilFcfa === null
        ? "Aucun seuil\u00A0: une seule approbation suffit."
        : "La règle s’applique aux prochaines approbations.",
  }),
  "tresorerie-accordee": {
    type: "succes",
    titre: "Trésorerie accordée",
    detail: "Ce compte peut maintenant saisir, approuver et payer des dépenses.",
  },
  "tresorerie-retiree": {
    type: "succes",
    titre: "Trésorerie retirée",
    detail: "Les approbations déjà données restent comptées.",
  },
});
