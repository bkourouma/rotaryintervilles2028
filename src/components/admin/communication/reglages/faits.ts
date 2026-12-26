import { declarerFaits } from "../../faits";

export const FAITS_REGLAGES = declarerFaits("reglages-communication", {
  accordee: {
    type: "succes",
    titre: "Compte habilité",
    detail: "Ses nouveaux droits valent dès maintenant.",
  },
  retiree: {
    type: "succes",
    titre: "Habilitation retirée",
    detail: "Le changement vaut dès maintenant.",
  },
});
