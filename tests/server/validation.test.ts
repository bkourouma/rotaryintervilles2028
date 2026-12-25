import { describe, expect, it } from "vitest";
import type { z } from "zod";

import { erreursZod } from "@/server/types";
import { inscriptionClubSchema } from "@/server/validation/club";
import { emailSchema, telephoneSchema } from "@/server/validation/commun";
import {
  dossierSchema,
  participantSchema,
  rechercheSchema,
} from "@/server/validation/inscription";
import { contactSchema } from "@/server/validation/messages";
import { declarerPaiementSchema } from "@/server/validation/paiement";

import { club, dossier, participant } from "./helpers/base";

function erreurs(schema: z.ZodType, valeur: unknown) {
  const resultat = schema.safeParse(valeur);
  return resultat.success ? {} : erreursZod(resultat.error);
}

describe("téléphone", () => {
  it.each([
    "0700000000",
    "07 00 00 00 00",
    "07.00.00.00.00",
    "(07) 00-00-00-00",
    "+225 07 00 00 00 00",
    "002250700000000",
    "2250700000000",
  ])("normalise %s", (saisie) => {
    expect(telephoneSchema.parse(saisie)).toBe("+2250700000000");
  });

  it.each([
    ["+33 6 00 00 00 00", "+33600000000"],
    ["0033 6.00.00.00.00", "+33600000000"],
    ["+1 (000) 000-0000", "+10000000000"],
    ["+999 00000", "+99900000"],
    ["+999 000 000 000 000", "+999000000000000"],
  ])("accepte le numéro étranger %s", (saisie, attendu) => {
    expect(telephoneSchema.parse(saisie)).toBe(attendu);
  });

  it.each([
    "070000000",
    "07000000000",
    "33600000000",
    "07 00 00 00 0a",
    "+225 07 00 00 00 0",
    "00225 07 00 00 00 000",
    "+0700000000",
    "000700000000",
    "+999 0000",
    "+999 000 000 000 0000",
    "+33 (0)6 00 00 00 00",
    "++33600000000",
    "33+600000000",
    "",
    700000000,
  ])("refuse %s", (saisie) => {
    expect(telephoneSchema.safeParse(saisie).success).toBe(false);
  });

  it("explique les deux formes admises", () => {
    const message = erreurs(telephoneSchema, "123");
    expect(JSON.stringify(message)).toContain("10 chiffres");
    expect(JSON.stringify(message)).toContain("indicatif");
  });
});

describe("e-mail", () => {
  it("retire les espaces et met en minuscules", () => {
    expect(emailSchema.parse("  Essai@Example.TEST ")).toBe("essai@example.test");
  });

  it("refuse une adresse invalide ou trop longue", () => {
    expect(emailSchema.safeParse("essai@").success).toBe(false);
    expect(emailSchema.safeParse(`${"a".repeat(250)}@example.test`).success).toBe(false);
  });
});

describe("dossier", () => {
  it("accepte une inscription individuelle et un groupe", () => {
    expect(dossierSchema.safeParse(dossier()).success).toBe(true);
    const groupe = dossier({ type: "GROUPE", participants: [participant(), participant()] });
    expect(dossierSchema.safeParse(groupe).success).toBe(true);
  });

  it.each([
    ["INDIVIDUELLE", 0],
    ["INDIVIDUELLE", 2],
    ["GROUPE", 1],
    ["GROUPE", 51],
  ])("refuse %s avec %i participant(s)", (type, nombre) => {
    const participants = Array.from({ length: nombre }, () => participant());
    expect(erreurs(dossierSchema, dossier({ type, participants }))).toHaveProperty(
      "participants",
    );
  });

  it("réserve ROTARACT aux Rotaractiens, même avec d'autres erreurs", () => {
    const invalide = participant({ formule: "ROTARACT", email: "x" });
    const resultat = erreurs(dossierSchema, dossier({ participants: [invalide] }));
    expect(resultat).toHaveProperty(["participants.0.formule"]);
    expect(resultat).toHaveProperty(["participants.0.email"]);
    const valide = participant({ qualite: "ROTARACTIEN", formule: "ROTARACT" });
    expect(participantSchema.safeParse(valide).success).toBe(true);
  });

  it("ignore les montants envoyés par le client", () => {
    const sortie = dossierSchema.parse({
      ...dossier({ participants: [participant({ tarifFcfa: 1 })] }),
      montantTotalFcfa: 1,
    });
    expect(sortie).not.toHaveProperty("montantTotalFcfa");
    expect(sortie.participants[0]).not.toHaveProperty("tarifFcfa");
  });

  it("traite un champ facultatif vide comme absent", () => {
    const sortie = participantSchema.parse(
      participant({ fonctionClub: "", restrictionsAlimentaires: "  " }),
    );
    expect(sortie.fonctionClub).toBeUndefined();
    expect(sortie.restrictionsAlimentaires).toBeUndefined();
  });

  it("donne des messages en français pour les champs manquants", () => {
    expect(erreurs(dossierSchema, {})).toEqual({
      type: ["Ce champ est obligatoire."],
      payeur: ["Ce champ est obligatoire."],
      participants: ["Ce champ est obligatoire."],
    });
    expect(erreurs(participantSchema, participant({ nom: undefined }))).toEqual({
      nom: ["Ce champ est obligatoire."],
    });
  });
});

describe("autres schémas", () => {
  it("normalise la référence", () => {
    const sortie = rechercheSchema.parse({
      reference: " dal-abcd2345 ",
      email: "a@example.test",
    });
    expect(sortie.reference).toBe("DAL-ABCD2345");
  });

  it("interprète le nombre de délégués", () => {
    const lire = (nombreDelegues: unknown) =>
      inscriptionClubSchema.safeParse(club({ nombreDelegues }));
    expect(lire("12").data?.nombreDelegues).toBe(12);
    expect(lire("").data?.nombreDelegues).toBeUndefined();
    expect(lire(undefined).success).toBe(true);
    for (const invalide of ["0", "501", "1,5", 2.5, "douze"]) {
      expect(lire(invalide).success).toBe(false);
    }
  });

  it("accepte le pot de miel et un téléphone de contact vide", () => {
    const sortie = contactSchema.parse({
      nom: "Essai",
      prenoms: "Fictif",
      email: "a@example.test",
      telephone: "",
      sujet: "Question fictive",
      message: "Message de test fictif.",
      siteWeb: "https://robot.example.test",
    });
    expect(sortie.telephone).toBeUndefined();
    expect(sortie.siteWeb).toBeTruthy();
  });

  it("contrôle la référence de transaction", () => {
    const base = { reference: "DAL-ABCD2345", email: "a@example.test", moyen: "WAVE" };
    const lire = (referenceTransaction: string) =>
      declarerPaiementSchema.safeParse({ ...base, referenceTransaction }).success;
    expect(lire("MP280101.1234.A56789")).toBe(true);
    expect(lire("abc")).toBe(false);
    expect(lire("<script>")).toBe(false);
    expect(lire("a".repeat(65))).toBe(false);
  });
});
