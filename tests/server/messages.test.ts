import { viderBase } from "./helpers/base";

import { beforeEach, describe, expect, it } from "vitest";

import {
  envoyerDemandePartenariat,
  envoyerMessageContact,
} from "@/server/actions/messages";
import { db } from "@/server/db";

beforeEach(viderBase);

const contact = {
  nom: "Essai",
  prenoms: "Visiteur Fictif",
  email: "visiteur@example.test",
  sujet: "Question fictive",
  message: "Ceci est un message de test.",
};

const partenariat = {
  organisation: "Organisation Fictive",
  nomContact: "Contact Fictif",
  email: "contact@example.test",
  telephone: "0700000004",
  formatInteret: "STAND_VILLAGE",
  message: "Ceci est une demande de test.",
};

const compter = async () =>
  (await db.contactMessage.count()) + (await db.partnerRequest.count());

describe("messages", () => {
  it("enregistre un message de contact", async () => {
    await expect(envoyerMessageContact({ ...contact, siteWeb: "" })).resolves.toEqual({
      ok: true,
    });
    await expect(db.contactMessage.findMany()).resolves.toMatchObject([
      { email: contact.email, telephone: null },
    ]);
  });

  it("enregistre une demande de partenariat", async () => {
    await expect(envoyerDemandePartenariat(partenariat)).resolves.toEqual({ ok: true });
    await expect(db.partnerRequest.findMany()).resolves.toMatchObject([
      { formatInteret: "STAND_VILLAGE", telephone: "+2250700000004" },
    ]);
  });

  it("refuse un format d'intérêt inconnu et une entrée absente", async () => {
    const resultat = await envoyerDemandePartenariat({
      ...partenariat,
      formatInteret: "INCONNU",
    });
    expect(resultat).toMatchObject({ ok: false, erreurs: { formatInteret: [expect.any(String)] } });
    expect((await envoyerMessageContact(undefined)).ok).toBe(false);
    expect(await compter()).toBe(0);
  });

  it("feint le succès sans rien enregistrer quand le pot de miel est rempli", async () => {
    const piege = { siteWeb: "https://robot.example.test" };
    await expect(envoyerMessageContact({ ...contact, ...piege })).resolves.toEqual({
      ok: true,
    });
    await expect(
      envoyerDemandePartenariat({ ...partenariat, ...piege }),
    ).resolves.toEqual({ ok: true });
    await expect(envoyerMessageContact(piege)).resolves.toEqual({ ok: true });
    expect(await compter()).toBe(0);
  });
});
