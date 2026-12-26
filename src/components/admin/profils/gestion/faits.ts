import { declarerFaits } from "../../faits";

export const FAITS_GESTION = declarerFaits("profil-gestion", {
  masque: {
    type: "succes",
    titre: "Profil masqué du site",
    detail:
      "Il n’est plus sur la page « Comité ». Les copies de la photo déjà en cache peuvent rester 7 jours au plus.",
  },
  reaffiche: {
    type: "succes",
    titre: "Profil réaffiché",
    detail: "Il apparaît sur la page « Comité » s’il est complet et le compte actif.",
  },
  ordre: { type: "succes", titre: "Ordre d’affichage enregistré", detail: "La liste en tient compte." },
});
