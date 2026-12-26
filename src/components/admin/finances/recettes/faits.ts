// Faits annoncés après une action sur les recettes et les prévisions.
import { declarerFaits } from "@/components/admin/faits";
import { accorder } from "@/components/admin/format";

export const FAITS_RECETTES = declarerFaits("finances-recettes", {
  saisie: {
    type: "succes",
    titre: "Recette saisie",
    detail: "Elle ne comptera qu’après sa validation par un autre compte habilité.",
  },
  modifiee: {
    type: "succes",
    titre: "Recette enregistrée",
    detail: "Un autre compte habilité que vous doit la valider.",
  },
  supprimee: {
    type: "succes",
    titre: "Recette supprimée",
    detail: "Elle a été retirée de la liste.",
  },
  validee: {
    type: "succes",
    titre: "Recette validée",
    detail: "Elle compte maintenant dans les recettes réalisées.",
  },
  changee: {
    type: "erreur",
    titre: "La recette a changé",
    detail:
      "Elle a été modifiée depuis son affichage\u00A0: rien n’a été validé. Relisez-la, puis validez.",
  },
  annulee: {
    type: "succes",
    titre: "Recette annulée",
    detail: "Elle reste consultable et ne compte plus dans les totaux.",
  },
  "prevision-ajoutee": {
    type: "succes",
    titre: "Prévision ajoutée",
    detail: "Les totaux sont à jour.",
  },
  "prevision-modifiee": {
    type: "succes",
    titre: "Prévision modifiée",
    detail: "Les totaux sont à jour.",
  },
  "prevision-supprimee": {
    type: "succes",
    titre: "Prévision supprimée",
    detail: "Elle ne compte plus dans les recettes prévues.",
  },
  "import-termine": (creees: number, ignorees: number) => ({
    type: "succes",
    titre: "Import terminé",
    detail: `${accorder(creees, "prévision créée", "prévisions créées")}\u00A0; ${accorder(ignorees, "ligne déjà enregistrée, ignorée", "lignes déjà enregistrées, ignorées")}.`,
  }),
});
