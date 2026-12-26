import {
  administrateur,
  compte,
  habilite,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderCommunication,
} from "./helpers";

import { beforeEach, expect, it, vi } from "vitest";

import {
  accorderCommunication,
  listerHabilitesCommunication,
  retirerCommunication,
} from "@/server/communication/actions/habilitations";
import { MESSAGES_HABILITATION as MESSAGES } from "@/server/communication/habilitations";
import { db } from "@/server/db";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderCommunication);

const refus = (message: string, champ = "_global") => ({
  ok: false,
  erreurs: { [champ]: [message] },
});
const estHabilite = async (id: string) =>
  (await db.compteComite.findUniqueOrThrow({ where: { id } })).communication;

it("accorde puis retire, en journalisant chaque changement une seule fois", async () => {
  const admin = await administrateur();
  const { id } = await sansCommission({ nom: "Cible Fictive" });
  await seConnecter(admin);

  for (let i = 0; i < 2; i++) {
    await expect(accorderCommunication(id)).resolves.toEqual({ ok: true });
  }
  expect(await estHabilite(id)).toBe(true);
  await expect(listerHabilitesCommunication()).resolves.toMatchObject({
    ok: true,
    comptes: [{ id, nom: "Cible Fictive", role: "MEMBRE", actif: true }],
  });
  for (let i = 0; i < 2; i++) {
    await expect(retirerCommunication(id)).resolves.toEqual({ ok: true });
  }
  expect(await estHabilite(id)).toBe(false);

  const journal = await db.journalAudit.findMany({ orderBy: { createdAt: "asc" } });
  expect(journal.map(({ acteur, action, cible }) => [acteur, action, cible])).toEqual([
    [admin.id, "COMMUNICATION_ACCORDEE", id],
    [admin.id, "COMMUNICATION_RETIREE", id],
  ]);
});

it("n'habilite pas un compte désactivé, mais lui retire l'habilitation", async () => {
  await seConnecter(await administrateur());
  const inactif = await compte({ actif: false });
  await expect(accorderCommunication(inactif.id)).resolves.toEqual(
    refus(MESSAGES.COMPTE_DESACTIVE, "compteId"),
  );
  const ancien = await habilite({ actif: false });
  await expect(retirerCommunication(ancien.id)).resolves.toEqual({ ok: true });
  expect(await estHabilite(ancien.id)).toBe(false);
});

it("refuse un compte inconnu ou un identifiant mal formé", async () => {
  await seConnecter(await administrateur());
  await expect(accorderCommunication("inconnu")).resolves.toEqual(
    refus(MESSAGES.COMPTE_INTROUVABLE, "compteId"),
  );
  await expect(accorderCommunication({ id: "x" })).resolves.toMatchObject({
    ok: false,
    erreurs: { compteId: [expect.any(String)] },
  });
});

it("refuse tout autre compte, habilité compris, et sans session", async () => {
  const cible = await sansCommission();
  const actions = [
    () => accorderCommunication(cible.id),
    () => retirerCommunication(cible.id),
    () => listerHabilitesCommunication(),
  ];
  for (const acteur of [await habilite(), await responsable("communication-marketing")]) {
    await seConnecter(acteur);
    for (const action of actions) {
      await expect(action()).resolves.toEqual(refus(DROITS_INSUFFISANTS));
    }
  }

  const admin = await administrateur();
  await seConnecter(admin);
  await db.compteComite.update({ where: { id: admin.id }, data: { actif: false } });
  for (const action of actions) await expect(action()).resolves.toEqual(refus("Accès refusé."));
  seDeconnecter();
  for (const action of actions) await expect(action()).resolves.toEqual(refus("Accès refusé."));

  expect(await estHabilite(cible.id)).toBe(false);
  expect(await db.journalAudit.count()).toBe(0);
});
