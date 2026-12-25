import { activite, membre, seConnecter, viderProjet } from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  compterNotificationsNonLues,
  lirePreferencesNotifications,
  listerNotifications,
  marquerNotificationLue,
  marquerToutesNotificationsLues,
  modifierPreferencesNotifications,
} from "@/server/projet/actions/notifications";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

async function preparer() {
  const moi = await membre("transport");
  const autre = await membre("transport");
  const { id: activiteId } = await activite({ auteurId: moi.id });
  const creer = (compteId: string, texte: string, rang: number) =>
    db.notification.create({
      data: {
        compteId,
        texte,
        type: "ACTIVITE_ATTRIBUEE",
        activiteId,
        createdAt: new Date(Date.UTC(2027, 0, rang)),
      },
    });
  const ancienne = await creer(moi.id, "Ancienne", 1);
  const recente = await creer(moi.id, "Récente", 2);
  const etrangere = await creer(autre.id, "D'un autre compte", 3);
  return { moi, autre, ancienne, recente, etrangere };
}

describe("notifications", () => {
  it("refuse tout sans session", async () => {
    const { ancienne } = await preparer();
    for (const resultat of [
      await listerNotifications(),
      await compterNotificationsNonLues(),
      await marquerNotificationLue(ancienne.id),
      await marquerToutesNotificationsLues(),
      await lirePreferencesNotifications(),
      await modifierPreferencesNotifications({ rappelsCourriel: false }),
    ]) {
      expect(resultat.ok).toBe(false);
    }
    expect(await db.notification.count({ where: { lueLe: null } })).toBe(3);
  });

  it("ne liste que les siennes, de la plus récente à la plus ancienne, par page", async () => {
    const { moi } = await preparer();
    await seConnecter(moi);
    await expect(listerNotifications({ parPage: 1 })).resolves.toMatchObject({
      ok: true,
      total: 2,
      nonLues: 2,
      notifications: [{ texte: "Récente", lue: false }],
    });
    await expect(listerNotifications({ parPage: 1, page: 2 })).resolves.toMatchObject({
      notifications: [{ texte: "Ancienne" }],
    });
    await expect(listerNotifications({ page: 0 })).resolves.toMatchObject({ ok: false });
  });

  it("marque une notification lue, une seule fois", async () => {
    const { moi, ancienne } = await preparer();
    await seConnecter(moi);
    await expect(marquerNotificationLue(ancienne.id)).resolves.toMatchObject({ ok: true });
    await expect(marquerNotificationLue(ancienne.id)).resolves.toMatchObject({ ok: true });
    await expect(compterNotificationsNonLues()).resolves.toMatchObject({ nonLues: 1 });
    await expect(listerNotifications({ nonLuesSeulement: true })).resolves.toMatchObject({
      total: 1,
      notifications: [{ texte: "Récente" }],
    });
  });

  it("ne touche jamais celles d'un autre compte", async () => {
    const { moi, etrangere } = await preparer();
    await seConnecter(moi);
    await expect(marquerNotificationLue(etrangere.id)).resolves.toEqual({
      ok: false,
      erreurs: { _global: ["Notification introuvable."] },
    });
    await expect(marquerToutesNotificationsLues()).resolves.toMatchObject({ marquees: 2 });
    expect(
      await db.notification.findUniqueOrThrow({ where: { id: etrangere.id } }),
    ).toMatchObject({ lueLe: null });
  });

  it("modifie la préférence du seul compte connecté", async () => {
    const { moi, autre } = await preparer();
    await seConnecter(moi);
    await expect(modifierPreferencesNotifications({})).resolves.toMatchObject({ ok: false });
    await expect(
      modifierPreferencesNotifications({ rappelsCourriel: false, compteId: autre.id }),
    ).resolves.toMatchObject({ ok: true, rappelsCourriel: false });
    await expect(lirePreferencesNotifications()).resolves.toMatchObject({
      rappelsCourriel: false,
    });
    expect(
      await db.compteComite.findUniqueOrThrow({ where: { id: autre.id } }),
    ).toMatchObject({ rappelsCourriel: true });
  });
});
