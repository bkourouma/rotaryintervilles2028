// Démarrage et déclaration d'un paiement. Module pur, importable côté formulaire.
import { z } from "zod";

import { choix, emailSchema, erreurDeType, referenceSchema, texte } from "./commun";
import { MOYENS_PAIEMENT } from "./constantes";

export const demarrerPaiementSchema = z.object(
  { reference: referenceSchema, email: emailSchema },
  { error: erreurDeType() },
);

export const declarerPaiementSchema = z.object(
  {
    reference: referenceSchema,
    email: emailSchema,
    moyen: choix(MOYENS_PAIEMENT),
    referenceTransaction: texte(4, 64).regex(/^[\p{L}\p{N} ._\-/#:]+$/u, {
      error:
        "La référence de transaction ne peut contenir que des lettres, des chiffres, des espaces et les signes . _ - / #\u00A0:",
    }),
  },
  { error: erreurDeType() },
);

export type DonneesDemarrerPaiement = z.output<typeof demarrerPaiementSchema>;
export type DonneesDeclarerPaiement = z.output<typeof declarerPaiementSchema>;
