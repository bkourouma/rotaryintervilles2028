// Faits annoncés sur l’écran d’envoi WhatsApp par liens.
import { declarerFaits } from "../../faits";
import { accorder } from "../../format";

export const FAITS_WHATSAPP = declarerFaits("communication-whatsapp", {
  marque: (restants: number) => ({
    type: "succes",
    titre: "Marqué comme envoyé",
    detail:
      restants > 0
        ? `Encore ${accorder(restants, "message")} à envoyer.`
        : "C’était le dernier message à envoyer.",
  }),
});
