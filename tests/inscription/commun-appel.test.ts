import { describe, expect, it } from "vitest";

import { appelerAction, MESSAGE_RESEAU } from "@/components/inscription/commun/appel";

const reseau = { ok: false, erreurs: { _global: [MESSAGE_RESEAU] } };

describe("appelerAction", () => {
  it("transmet un succès et un échec tels quels", async () => {
    await expect(appelerAction(async () => ({ ok: true as const, n: 1 }))).resolves.toEqual({
      ok: true,
      n: 1,
    });
    const echec = { ok: false as const, erreurs: { moyen: ["Choisissez."] } };
    await expect(appelerAction(async () => echec)).resolves.toBe(echec);
  });

  it("transforme une exception en erreur générale", async () => {
    await expect(
      appelerAction(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ).resolves.toEqual(reseau);
  });

  it("transforme une réponse absente en erreur générale", async () => {
    await expect(appelerAction(async () => undefined as never)).resolves.toEqual(reseau);
  });
});
