import { declarerFaits } from "../../faits";

export const FAITS_MODELES = declarerFaits("modeles-message", {
  cree: {
    type: "succes",
    titre: "Modèle créé",
    detail: "Il est proposé dans « Nouveau message ».",
  },
  modifie: {
    type: "succes",
    titre: "Modèle enregistré",
    detail: "Les envois déjà préparés gardent leur texte.",
  },
  supprime: {
    type: "succes",
    titre: "Modèle supprimé",
    detail: "Les envois déjà préparés gardent leur texte.",
  },
});
