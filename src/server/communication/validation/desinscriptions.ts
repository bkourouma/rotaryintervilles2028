// Schémas des actions sur les désinscriptions. Module pur, importable côté formulaire.
import { z } from "zod";

import { nettoyerTexte, sansCoordonnees } from "@/server/profils/validation";
import { emailSchema, erreurDeType, telephoneSchema, texte } from "@/server/validation/commun";

/** Une adresse OU un numéro, sous sa forme normalisée (minuscules, ou E.164). */
export const contactSchema = z.string({ error: erreurDeType() }).transform((saisie, contexte) => {
  const lu = (saisie.includes("@") ? emailSchema : telephoneSchema).safeParse(saisie);
  if (lu.success) return lu.data;
  contexte.addIssue({ code: "custom", message: lu.error.issues[0].message });
  return z.NEVER;
});

export const desabonnementContactSchema = z.object({ contact: contactSchema });
export type DesabonnementContact = z.output<typeof desabonnementContactSchema>;

export const LONGUEUR_MAX_MOTIF_RETABLISSEMENT = 300;
export const MOTIF_AVEC_COORDONNEES =
  "N'indiquez ni adresse ni numéro dans le motif : il est conservé dans le journal.";

/** Le numéro à rétablir, même écrit sans son indicatif. */
const citeLeNumero = (motif: string, contact: string) =>
  !contact.includes("@") &&
  motif.normalize("NFKC").replace(/\D/g, "").includes(contact.slice(-8));

export const retablissementContactSchema = z
  .object({
    contact: contactSchema,
    motif: z
      .string({ error: erreurDeType() })
      .transform((saisie) => nettoyerTexte(saisie))
      .pipe(texte(3, LONGUEUR_MAX_MOTIF_RETABLISSEMENT))
      .refine(sansCoordonnees, { error: MOTIF_AVEC_COORDONNEES }),
  })
  .refine(({ contact, motif }) => !citeLeNumero(motif, contact), {
    error: MOTIF_AVEC_COORDONNEES,
    path: ["motif"],
  });
export type RetablissementContact = z.output<typeof retablissementContactSchema>;
