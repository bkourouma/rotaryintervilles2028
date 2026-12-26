import { declarerFaits } from "../../faits";
import { accorder } from "../../format";

export const FAITS_ENVOIS = declarerFaits("envois", {
  annule: {
    type: "succes",
    titre: "Envoi annulé",
    detail: "Plus aucun message de cet envoi ne partira.",
  },
  repris: (nombre: number) => ({
    type: "succes",
    titre: "Envois repris",
    detail: `${accorder(nombre, "message")} en attente, au prochain passage de la file d’envoi.`,
  }),
  "rien-a-reprendre": {
    type: "information",
    titre: "Aucun message repris",
    detail: "Aucun échec ne pouvait être repris.",
  },
});
