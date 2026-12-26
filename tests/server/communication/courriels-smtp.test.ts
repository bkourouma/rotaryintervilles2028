import { dossier, viderBase } from "../helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const simulation = vi.hoisted(() => ({
  sendMail: vi.fn(async () => ({})),
  createTransport: vi.fn(),
}));
vi.mock("nodemailer", () => ({ createTransport: simulation.createTransport }));

import { creerDossier } from "@/server/actions/inscription";
import { envoyerConfirmationPaiement } from "@/server/courriels";
import { natureErreurSmtp } from "@/server/courriels/smtp";

beforeEach(async () => {
  await viderBase();
  simulation.createTransport.mockReset().mockReturnValue({ sendMail: simulation.sendMail });
  simulation.sendMail.mockClear();
  vi.stubEnv("SMTP_HOST", "smtp.example.test");
  vi.stubEnv("SMTP_FROM", "comite@example.test");
});
afterEach(() => vi.unstubAllEnvs());

describe("courriels automatiques", () => {
  it("la confirmation d'inscription passe par le transport SMTP", async () => {
    await expect(creerDossier(dossier())).resolves.toMatchObject({ ok: true });
    expect(simulation.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "", address: "payeur@example.test" },
        subject: expect.stringContaining("Inscription enregistrée"),
      }),
    );
  });

  it("la confirmation de paiement aussi", async () => {
    await envoyerConfirmationPaiement({
      reference: "REF-FICTIVE",
      email: "payeur@example.test",
      prenoms: "Payeur Fictif",
      nom: "Essai",
      montantFcfa: 1000,
    });
    expect(simulation.sendMail).toHaveBeenCalledOnce();
  });
});

describe("classement des échecs SMTP", () => {
  it.each([
    [{ responseCode: 550 }, "DEFINITIVE"],
    [{ responseCode: 421 }, "TEMPORAIRE"],
    [{ code: "ETIMEDOUT", timeoutType: "CONNECT_TIMEOUT" }, "TEMPORAIRE"],
    [{ code: "ESOCKET", originalCode: "ECONNREFUSED" }, "TEMPORAIRE"],
    [{ code: "ETIMEDOUT", timeoutType: "SOCKET_TIMEOUT" }, "INCONNUE"],
    [{ code: "ECONNECTION" }, "INCONNUE"],
    [{}, "INCONNUE"],
  ])("%j : %s", (proprietes, nature) => {
    expect(natureErreurSmtp(Object.assign(new Error("a@example.test"), proprietes))).toMatchObject({
      nature,
    });
  });
});
