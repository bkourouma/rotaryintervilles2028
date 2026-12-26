import { declarerFaits } from "../../faits";

export const FAITS_DESINSCRIPTIONS = declarerFaits("desinscriptions", {
  desabonne: {
    type: "succes",
    titre: "Contact désabonné",
    detail:
      "Il ne recevra plus les messages d’information. Les informations pratiques continuent.",
  },
  retabli: {
    type: "succes",
    titre: "Contact rétabli",
    detail: "Seul ce contact est rétabli. Aucun accord n’a été créé.",
  },
});
