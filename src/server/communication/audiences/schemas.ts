// Entrées des aperçus. Module pur, importable côté formulaire.
import { z } from "zod";

import { erreurDeType, facultatif, texte } from "@/server/validation/commun";

import { cibleAudienceSchema } from "../validation/audiences";
import { champsContenu, controlerContenu } from "../validation/modeles";

const { canal, categorie, objet, corps } = champsContenu;

export const apercuAudienceSchema = z
  .object(
    { cible: cibleAudienceSchema, canal, categorie, objet, corps: facultatif(corps) },
    { error: erreurDeType() },
  )
  .superRefine(({ corps, ...reste }, contexte) => {
    // Sans texte, aucun contenu à contrôler.
    if (corps !== undefined) controlerContenu({ ...reste, corps }, contexte);
  });

export const apercuMessageSchema = z
  .object(
    {
      cible: cibleAudienceSchema,
      ...champsContenu,
      /** `cle` d'un destinataire de l'audience ; absente : le premier. */
      destinataire: facultatif(texte(1, 254)),
    },
    { error: erreurDeType() },
  )
  .superRefine(controlerContenu);
