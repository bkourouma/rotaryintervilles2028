// Filtres de coordonnées : motif de rétablissement et champs publics. Données fictives.
import { describe, expect, it } from "vitest";

import {
  MOTIF_AVEC_COORDONNEES,
  retablissementContactSchema,
} from "@/server/communication/validation/desinscriptions";
import { sansCoordonnees } from "@/server/profils/validation";

const lireMotif = (motif: string) =>
  retablissementContactSchema.safeParse({ contact: "abonne@example.test", motif });

describe("motif de rétablissement", () => {
  it.each([
    "eve[at]example[.]test",
    "eve (at) example (.) test",
    "eve {AT} example {dot} test",
    "eve [arobase] example (Point) test",
    "eve at example dot test",
    "Eve AT example DOT test",
    "eve arobase example point test",
    "eve Arobase example.test",
    "eve at example.test",
    "eve@example point test",
    "eve@example[.]test",
    "eve arobase mail point example point test",
    "Appel du O7 OO OO OO 99",
    "Appel du o7oooooo99",
    "Appel au 07 00 00 99",
    "Appel au 27-22-00-99",
    "Appel au 07/00/00/99",
    "Appel au [07] 00 00 99",
    "Appel au ０７ ００ ００ ９９",
  ])("refuse « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toMatchObject([
      { path: ["motif"], message: MOTIF_AVEC_COORDONNEES },
    ]);
  });

  it.each([
    "Demande reçue le 12 mars 2026.",
    "Appel du 12 mars 2026 à 14h30.",
    "Elle souhaite revenir, à ce point.",
    "Un point sur le dossier a été fait avec elle.",
    "Point fait at the meeting. Point final.",
    "Vu au point d'accueil, puis au point de départ.",
    "Demande orale (point 3 de la réunion).",
    "Contact rétabli à sa demande.",
    "Numéro 1234567 du registre papier.",
    "Appel reçu en 2026, 2e demande.",
    "Demande confirmée à 14:30, salle 2.",
  ])("admet « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toBeUndefined();
  });

  it.each([
    "Appel du 12/03/2026",
    "Appel du 12.03.2026",
    "Appel du 12-03-2026",
    "Demande du 12/03/2026.",
    "Appels des 12/03/2026, 15/03/2026",
    "Appels des 01.01.1999 - 31.12.2000, 15-03-2026.",
  ])("admet les dates en chiffres « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toBeUndefined();
  });

  it.each([
    "Vu le 07.07.2007 11",
    "Appel au 07 00 00 00 11",
    "Appel au 0700000011",
    "Appel au O7 OO OO OO 11",
    "Vu le 12/03/2026 0700000011",
    "Vu le 12/03/2026 OO",
    "Appel au +12.03.2026",
    "Vu le 32/03/2026",
    "Vu le 00/03/2026",
    "Vu le 12/13/2026",
    "Vu le 12/03/1826",
    "Vu le 12/03-2026",
    "Vu le 12 03 2026",
    "Vu le 112/03/2026",
    "Vu le 12/03/20261",
  ])("refuse toujours « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toMatchObject([
      { path: ["motif"], message: MOTIF_AVEC_COORDONNEES },
    ]);
  });

  it.each([
    "Le 12/03/2026, 2 messages",
    "Le 12/03/2026; 12 appels reçus.",
    "Appels des 12/03/2026, 15/03/2026, 3 fois.",
  ])("admet un petit nombre isolé après une date « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toBeUndefined();
  });

  it.each([
    "07.07.2007 11",
    "07.07.2007, 11",
    "07 00 00 00 11",
    "0700000011",
    "12/03/2026 0700000011",
    "12/03/2026 OO",
    "07.07.2007, 11 OO",
    "07.07.2007, 11, merci",
    "07.07.2007 11 messages",
    "Le 12/03/2026, 112 messages",
    "07&00&00&00&99",
    "07 # 00 # 00 # 00 # 99",
    "07*00*00*00*99",
    "07_00_00_00_99",
    "07|00|00|00|99",
    "07🙂00🙂00🙂00🙂99",
    "07 ☎️ 00 👍🏽 00 👨\u200D👩 00 🇨🇮 99",
    "0️⃣7️⃣0️⃣0️⃣0️⃣0️⃣0️⃣0️⃣9️⃣9️⃣",
    "07\u030100\u030100\u030100\u030199",
  ])("refuse le numéro « %s »", (motif) => {
    expect(lireMotif(motif).error?.issues).toMatchObject([
      { path: ["motif"], message: MOTIF_AVEC_COORDONNEES },
    ]);
  });

  it("refuse une date qui cite le numéro du contact", () => {
    const lu = retablissementContactSchema.safeParse({
      contact: "+2250712032026",
      motif: "Appel du 12/03/2026",
    });
    expect(lu.error?.issues).toMatchObject([{ path: ["motif"], message: MOTIF_AVEC_COORDONNEES }]);
  });
});

describe("champs publics", () => {
  // Les règles du motif ne s'appliquent pas aux biographies.
  it.each([
    "eve at example dot test",
    "eve arobase example point test",
    "Mandat du 01/07/2021.",
    "Matricule consulaire 2019 0045 7821",
    "Matricule : 2019 0045 7821.",
    "MATRICULE n° 2015 0000 0001",
  ])("admet « %s »", (texte) => {
    expect(sansCoordonnees(texte)).toBe(true);
  });

  it.each([
    "2019 0045 7821",
    "Matricule 07 00 00 00 99",
    "Matricule consulaire : 0700000099",
    "Matricule +225 07 00 00 00 99",
    "Matricule 00225 0700000099",
    "Matricule +2019 0045 7821",
    "Matricule 0019 0045 7821",
    "Matricule 2007 0000 0099",
    "Matricule 2019 0045 7821 07 00 00 00 99",
    "Matricule 2019 0045 7821, tél. 07 00 00 00 99",
    "Immatricule 2019 0045 7821",
  ])("refuse « %s »", (texte) => {
    expect(sansCoordonnees(texte)).toBe(false);
  });
});
