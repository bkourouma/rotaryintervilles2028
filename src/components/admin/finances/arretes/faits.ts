// Faits annoncés après un arrêté des comptes ou un réglage du budget.
import { declarerFaits } from "@/components/admin/faits";

export const FAITS_ARRETES = declarerFaits("finances-arretes", {
  "comptes-arretes": {
    type: "succes",
    titre: "Comptes arrêtés",
    detail: "Cet arrêté ne se modifie pas. Vous pouvez l’exporter ou l’imprimer.",
  },
  "exercice-enregistre": (efface: boolean) => ({
    type: "succes",
    titre: "Dates de l’exercice enregistrées",
    detail: efface
      ? "Aucune date\u00A0: la trésorerie suit les opérations enregistrées."
      : "La trésorerie suit ces dates par défaut.",
  }),
  "categorie-creee": {
    type: "succes",
    titre: "Catégorie créée",
    detail: "Elle est proposée pour les nouvelles recettes.",
  },
  "categorie-renommee": {
    type: "succes",
    titre: "Catégorie renommée",
    detail: "Ses recettes gardent leur rattachement.",
  },
  "categorie-desactivee": {
    type: "succes",
    titre: "Catégorie désactivée",
    detail: "Elle n’est plus proposée. Ses recettes restent comptées.",
  },
  "categorie-reactivee": {
    type: "succes",
    titre: "Catégorie réactivée",
    detail: "Elle est de nouveau proposée.",
  },
});
