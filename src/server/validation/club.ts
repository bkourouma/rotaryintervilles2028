// Inscription d'un club. Module pur, importable côté formulaire.
import { z } from "zod";

import { caseACocherSchema, emailSchema, erreurDeType, telephoneSchema, texte } from "./commun";
import { cleIdempotenceSchema } from "./inscription";

const NOMBRE_INVALIDE = "Indiquez un nombre entier de délégués entre 1 et 500.";

// Accepte la chaîne d'un champ de formulaire ; vide vaut « absent ».
const nombreDeleguesSchema = z
  .preprocess(
    (valeur) => {
      if (valeur === null) return undefined;
      if (typeof valeur !== "string") return valeur;
      const saisie = valeur.trim();
      if (saisie === "") return undefined;
      return /^\d+$/.test(saisie) ? Number(saisie) : valeur;
    },
    z
      .number({ error: NOMBRE_INVALIDE })
      .int({ error: NOMBRE_INVALIDE })
      .min(1, { error: NOMBRE_INVALIDE })
      .max(500, { error: NOMBRE_INVALIDE })
      .optional(),
  )
  .optional();

export const inscriptionClubSchema = z.object(
  {
    nomClub: texte(2, 120),
    ville: texte(2, 80),
    contact: z.object(
      {
        nom: texte(2, 80),
        prenoms: texte(2, 120),
        fonction: texte(2, 80),
        email: emailSchema,
        telephone: telephoneSchema,
        /** Accord pour les messages d'information ; absent vaut « non ». */
        accordInformation: caseACocherSchema,
      },
      { error: erreurDeType() },
    ),
    nombreDelegues: nombreDeleguesSchema,
    cleIdempotence: cleIdempotenceSchema,
  },
  { error: erreurDeType() },
);

export type DonneesInscriptionClub = z.output<typeof inscriptionClubSchema>;
