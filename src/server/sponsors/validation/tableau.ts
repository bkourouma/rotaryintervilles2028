// Schémas du tableau de bord du sponsoring. Module pur, importable côté formulaire.
import { z } from "zod";

import { erreurDeType, montantFcfaSchema } from "@/server/projet/validation/commun";

/** `null` ou vide : aucun objectif. */
export const objectifSchema = z.object(
  {
    objectifFcfa: z.preprocess(
      (valeur) => (valeur === "" ? null : valeur),
      montantFcfaSchema.nullable(),
    ),
  },
  { error: erreurDeType() },
);
