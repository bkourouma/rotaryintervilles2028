// Schémas de l'affichage public des sponsors et limites d'un logo. Module pur, importable
// côté formulaire.
import { z } from "zod";

import { erreurDeType, identifiantSchema } from "@/server/projet/validation/commun";

export { identifiantSchema } from "@/server/projet/validation/commun";

export const TAILLE_MAX_LOGO = 5 * 1024 * 1024;

/** Extensions admises d'un logo. Pas de SVG : il peut porter du code. */
export const EXTENSIONS_LOGO = ["jpg", "jpeg", "png", "webp"] as const;
export type ExtensionLogo = (typeof EXTENSIONS_LOGO)[number];

/** Valeur de l'attribut `accept` du champ de fichier. */
export const ACCEPT_LOGO = EXTENSIONS_LOGO.map((extension) => `.${extension}`).join(",");

export const masquageSchema = z.object(
  {
    entrepriseId: identifiantSchema,
    // Exigé : une valeur absente ne doit pas remettre un sponsor en ligne.
    masquee: z.boolean({ error: erreurDeType() }),
  },
  { error: erreurDeType() },
);
export type Masquage = z.output<typeof masquageSchema>;

const ENTREPRISES_MAX = 200;

/** Les entreprises d'un même format, toutes, dans l'ordre voulu. */
export const ordreAffichageSchema = z.object(
  {
    entrepriseIds: z
      .array(identifiantSchema, { error: erreurDeType() })
      .min(1, { error: "Choisissez au moins une entreprise." })
      .max(ENTREPRISES_MAX, { error: `Choisissez au plus ${ENTREPRISES_MAX} entreprises.` })
      .refine((ids) => new Set(ids).size === ids.length, {
        error: "Une entreprise figure deux fois dans la liste.",
      }),
  },
  { error: erreurDeType() },
);
export type OrdreAffichage = z.output<typeof ordreAffichageSchema>;
