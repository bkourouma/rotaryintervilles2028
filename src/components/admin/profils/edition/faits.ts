import { declarerFaits } from "../../faits";

const PUBLIC =
  "Le profil est public : la page « Comité » affiche la photo, le nom, la fonction, le club et la biographie.";
const INCOMPLET = "Le profil n’est pas encore public : des éléments manquent.";
const MASQUE = "Le profil reste masqué du site public par un administrateur.";

export const FAITS_EDITION = declarerFaits("profil-edition", {
  "enregistre-public": { type: "succes", titre: "Profil enregistré", detail: PUBLIC },
  "enregistre-incomplet": { type: "succes", titre: "Profil enregistré", detail: INCOMPLET },
  "enregistre-masque": { type: "succes", titre: "Profil enregistré", detail: MASQUE },
  enregistre: { type: "succes", titre: "Profil enregistré", detail: "Vos saisies sont gardées." },
  "photo-public": { type: "succes", titre: "Photo enregistrée", detail: PUBLIC },
  "photo-incomplet": { type: "succes", titre: "Photo enregistrée", detail: INCOMPLET },
  "photo-masque": { type: "succes", titre: "Photo enregistrée", detail: MASQUE },
  photo: { type: "succes", titre: "Photo enregistrée", detail: "Elle remplace la précédente." },
  "photo-retiree": {
    type: "succes",
    titre: "Photo retirée",
    detail:
      "Sans photo, le profil n’est pas sur la page « Comité ». Les copies déjà en cache peuvent rester 7 jours au plus.",
  },
  "photo-refusee": (motif: string) => ({
    type: "erreur",
    titre: "La photo n’a pas été enregistrée",
    detail: motif,
  }),
});
