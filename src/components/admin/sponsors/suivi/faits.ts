import { declarerFaits } from "@/components/admin/faits";
import { accorder } from "@/components/admin/format";

export const FAITS_SUIVI = declarerFaits("sponsors-suivi", {
  "contact-ajoute": {
    type: "succes",
    titre: "Contact ajouté",
    detail: "Il figure dans les contacts de l’entreprise.",
  },
  "contact-modifie": {
    type: "succes",
    titre: "Contact modifié",
    detail: "La fiche est à jour.",
  },
  "contact-supprime": {
    type: "succes",
    titre: "Contact supprimé",
    detail: "Il ne figure plus sur la fiche.",
  },
  "echange-ajoute": {
    type: "succes",
    titre: "Échange noté",
    detail: "Il figure dans le journal.",
  },
  "echange-modifie": {
    type: "succes",
    titre: "Échange modifié",
    detail: "Le journal est à jour.",
  },
  "relance-faite": {
    type: "succes",
    titre: "Relance faite",
    detail: "Elle ne figure plus dans les relances dues.",
  },
  "activite-creee": {
    type: "succes",
    titre: "Activité créée",
    detail: "Elle est liée à cet échange.",
  },
  "contrepartie-ajoutee": {
    type: "succes",
    titre: "Contrepartie ajoutée",
    detail: "Elle figure parmi les contreparties dues.",
  },
  "contreparties-ajoutees": (nombre: number) => ({
    type: "succes",
    titre: "Contreparties enregistrées",
    detail: `${accorder(nombre, "contrepartie ajoutée", "contreparties ajoutées")}.`,
  }),
  "contrepartie-modifiee": {
    type: "succes",
    titre: "Contrepartie modifiée",
    detail: "La fiche est à jour.",
  },
  "contrepartie-supprimee": {
    type: "succes",
    titre: "Contrepartie supprimée",
    detail: "Elle n’est plus due.",
  },
  "piece-ajoutee": {
    type: "succes",
    titre: "Pièce ajoutée",
    detail: "Elle figure sur la fiche.",
  },
  "piece-retiree": {
    type: "succes",
    titre: "Pièce retirée",
    detail: "Elle n’est plus jointe.",
  },
  "piece-introuvable": {
    type: "erreur",
    titre: "Pièce non confirmée",
    detail: "Le fichier n’apparaît pas sur la fiche. Vérifiez la liste, puis recommencez au besoin.",
  },
});
