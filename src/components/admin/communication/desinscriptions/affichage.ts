// Ce que l’écran « Désinscriptions » montre. Module pur. Adresses et numéros ne vont jamais
// dans une adresse de page, une ancre ou un identifiant.
import {
  peutDesabonnerContact,
  peutRetablirContact,
  peutVoirDesinscriptions,
  type Profil,
} from "@/server/communication/droits";
import type { Desinscription } from "@/server/communication/desabonnement";

import { formatTelephone } from "../../format";

export function droitsDesinscriptions(profil: Profil) {
  return {
    voir: peutVoirDesinscriptions(profil),
    desabonner: peutDesabonnerContact(profil),
    retablir: peutRetablirContact(profil),
  };
}

/** Une ligne porte une adresse OU un numéro. `valeur` : telle qu’enregistrée. */
export function contactDe({ email, telephone }: Pick<Desinscription, "email" | "telephone">) {
  return email
    ? { sorte: "Adresse e-mail", cette: "cette adresse", valeur: email, lisible: email }
    : {
        sorte: "Numéro",
        cette: "ce numéro",
        valeur: telephone ?? "",
        lisible: formatTelephone(telephone ?? ""),
      };
}
