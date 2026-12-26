// Formulaires de contact et de partenariat. Module pur, importable côté formulaire.
import { z } from "zod";

import {
  choix,
  emailSchema,
  erreurDeType,
  facultatif,
  telephoneSchema,
  texte,
} from "./commun";
import { FORMATS_INTERET } from "./constantes";

// Champ « pot de miel » anti-robot : accepté quel qu'il soit, le service décide.
const siteWeb = z.unknown().optional();

export const contactSchema = z.object(
  {
    nom: texte(2, 80),
    prenoms: texte(2, 120),
    email: emailSchema,
    telephone: facultatif(telephoneSchema),
    sujet: texte(3, 150),
    message: texte(10, 3000),
    siteWeb,
  },
  { error: erreurDeType() },
);

export const partenariatSchema = z.object(
  {
    organisation: texte(2, 150),
    nomContact: texte(2, 120),
    fonction: facultatif(texte(2, 80)),
    email: emailSchema,
    telephone: telephoneSchema,
    formatInteret: choix(FORMATS_INTERET),
    message: texte(10, 3000),
    siteWeb,
  },
  { error: erreurDeType() },
);

export type DonneesContact = z.output<typeof contactSchema>;
export type DonneesPartenariat = z.output<typeof partenariatSchema>;
