// Faits annoncés sur l’écran d’envoi WhatsApp par liens.
import { LIBELLE_NUMERO_INJOIGNABLE } from "@/server/communication/constantes";

import { declarerFaits } from "../../faits";
import { accorder, neutraliser } from "../../format";

const suite = (restants: number) =>
  restants > 0
    ? `Encore ${accorder(restants, "message")} à envoyer.`
    : "C’était le dernier message à envoyer.";

export const FAITS_WHATSAPP = declarerFaits("communication-whatsapp", {
  marque: (restants: number) => ({
    type: "succes",
    titre: "Marqué comme envoyé",
    detail: suite(restants),
  }),
  injoignable: (restants: number) => ({
    type: "information",
    titre: LIBELLE_NUMERO_INJOIGNABLE,
    detail:
      restants > 0
        ? `Personne retirée de la file. ${suite(restants)}`
        : "Personne retirée de la file. Il n’y a plus de message à envoyer.",
  }),
  dejaTraite: (message: string) => ({
    type: "information",
    titre: "Personne déjà traitée",
    detail: neutraliser(message),
  }),
});
