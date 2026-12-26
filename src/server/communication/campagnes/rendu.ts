// Message d'un destinataire d'une campagne, avec son lien de désabonnement au besoin.
import type { Prisma } from "@/generated/prisma/client";

import type { CanalMessage, CategorieMessage } from "../constantes";
import { lienDesabonnement } from "../desabonnement";
import { rendreMessage, type RenduMessage } from "../modeles/rendu";
import type { VariablesDestinataire } from "../types";

export interface ContenuCampagne {
  canal: CanalMessage;
  categorie: CategorieMessage;
  objet: string | null;
  corps: string;
}

/** Le lien n'est créé que s'il figure dans le message ; il vaut pour le contact du canal. */
export async function preparerMessage(
  campagne: ContenuCampagne,
  destinataire: { email: string | null; telephone: string | null; variables: unknown },
  client?: Prisma.TransactionClient,
): Promise<RenduMessage> {
  const { canal, categorie, objet, corps } = campagne;
  const avecLien =
    categorie === "INFORMATION" ||
    `${objet ?? ""} ${corps}`.includes("lienDesabonnement");
  const lien =
    avecLien && (canal === "EMAIL" ? destinataire.email : destinataire.telephone)
      ? await lienDesabonnement(canal, destinataire, client)
      : null;
  return rendreMessage({ objet, corps }, destinataire.variables as VariablesDestinataire, {
    canal,
    categorie,
    lienDesabonnement: lien,
  });
}
