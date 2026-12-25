import { dossier, viderBase } from "../helpers/base";

import { createServer, type Socket } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const simulation = vi.hoisted(() => ({
  sendMail: vi.fn(async () => ({})),
  createTransport: vi.fn(),
}));
vi.mock("nodemailer", () => ({ createTransport: simulation.createTransport }));

import { creerDossier } from "@/server/actions/inscription";
import { mailerConsole, obtenirMailer, definirMailer } from "@/server/courriels";
import { lireConfigurationSmtp } from "@/server/courriels/smtp";
import { db } from "@/server/db";

const COURRIEL = { a: "essai@example.test", sujet: "Sujet fictif", texte: "Texte fictif." };

function configurer(surcharges: Record<string, string> = {}) {
  const env = {
    SMTP_HOST: "smtp.example.test",
    SMTP_PORT: "",
    SMTP_USER: "utilisateur-fictif",
    SMTP_PASSWORD: "secret-fictif",
    SMTP_FROM: "Comité fictif <comite@example.test>",
    ...surcharges,
  };
  for (const [nom, valeur] of Object.entries(env)) vi.stubEnv(nom, valeur);
}

beforeEach(() => {
  simulation.createTransport.mockReset().mockReturnValue({ sendMail: simulation.sendMail });
  simulation.sendMail.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// Déclaré avant le bloc suivant, dont le dernier test impose un transport.
describe("un envoi en échec ne fait pas échouer l'inscription", () => {
  beforeEach(async () => {
    await viderBase();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  async function inscrire() {
    const resultat = await creerDossier(dossier());
    expect(resultat).toMatchObject({ ok: true });
    expect(await db.dossierInscription.count()).toBe(1);
    expect(console.error).toHaveBeenCalledOnce();
  }

  it("quand le transport échoue", async () => {
    configurer();
    simulation.sendMail.mockRejectedValueOnce(new Error("refus fictif"));
    await inscrire();
    expect(simulation.sendMail).toHaveBeenCalledOnce();
  });

  it("quand le transport dépasse la durée totale", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    configurer();
    const appele = new Promise<void>((resoudre) => {
      simulation.sendMail.mockImplementationOnce(() => {
        resoudre();
        return new Promise(() => {});
      });
    });
    const inscription = inscrire();
    await appele;
    await vi.advanceTimersByTimeAsync(15_000);
    await inscription;
  });

  // Vrai nodemailer face à un serveur local qui accepte la connexion et reste muet.
  it("quand le serveur reste muet", { timeout: 20_000 }, async () => {
    const reel = await vi.importActual<typeof import("nodemailer")>("nodemailer");
    simulation.createTransport.mockImplementation(reel.createTransport);
    const connexions: Socket[] = [];
    const serveur = createServer((socket) => void connexions.push(socket));
    await new Promise<void>((pret) => serveur.listen(0, "127.0.0.1", pret));
    try {
      const { port } = serveur.address() as { port: number };
      configurer({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port) });
      const debut = Date.now();
      await inscrire();
      expect(connexions).toHaveLength(1);
      expect(Date.now() - debut).toBeLessThan(15_000);
    } finally {
      for (const socket of connexions) socket.destroy();
      serveur.close();
    }
  });
});

describe("transport SMTP", () => {
  it.each(["SMTP_HOST", "SMTP_FROM"])("reste sur la console si %s est vide", (variable) => {
    configurer({ [variable]: "  " });
    expect(obtenirMailer()).toBe(mailerConsole);
    expect(simulation.createTransport).not.toHaveBeenCalled();
  });

  it("envoie avec STARTTLS exigé, certificat vérifié et délais bornés", async () => {
    configurer();
    await obtenirMailer().envoyer(COURRIEL);
    expect(simulation.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.example.test",
        port: 587,
        secure: false,
        requireTLS: true,
        tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
        auth: { user: "utilisateur-fictif", pass: "secret-fictif" },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 10_000,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
    );
    expect(simulation.sendMail).toHaveBeenCalledWith({
      from: "Comité fictif <comite@example.test>",
      to: { name: "", address: COURRIEL.a },
      subject: COURRIEL.sujet,
      text: COURRIEL.texte,
    });
  });

  it("utilise le TLS implicite sur le port 465, sans authentification si elle est vide", async () => {
    configurer({ SMTP_PORT: "465", SMTP_USER: "" });
    await obtenirMailer().envoyer(COURRIEL);
    const options = simulation.createTransport.mock.calls[0][0];
    expect(options).toMatchObject({ port: 465, secure: true, requireTLS: false });
    expect(options).not.toHaveProperty("auth");
  });

  it("corrige un port illisible", () => {
    expect(
      lireConfigurationSmtp({ SMTP_HOST: "h", SMTP_FROM: "a@b.test", SMTP_PORT: "abc" })?.port,
    ).toBe(587);
  });

  it("neutralise les retours à la ligne des en-têtes", async () => {
    configurer();
    await obtenirMailer().envoyer({ ...COURRIEL, sujet: "Titre\r\nBcc: tiers@example.test" });
    expect(simulation.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ subject: "Titre Bcc: tiers@example.test" }),
    );
  });

  it.each([
    "a@example.test\r\nBcc: b@example.test",
    "a@example.test, b@example.test",
    "Nom <a@example.test>",
    "",
  ])("refuse l'adresse %j sans la citer", async (a) => {
    configurer();
    const erreur = await obtenirMailer()
      .envoyer({ ...COURRIEL, a })
      .catch((e: Error) => e);
    expect(erreur).toBeInstanceOf(Error);
    expect((erreur as Error).message).not.toContain("example");
    expect(simulation.sendMail).not.toHaveBeenCalled();
  });

  it("abandonne un envoi au-delà de la durée totale", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    configurer();
    simulation.sendMail.mockImplementationOnce(() => new Promise(() => {}));
    const envoi = obtenirMailer()
      .envoyer(COURRIEL)
      .catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(envoi).resolves.toBe("Délai d'envoi dépassé.");
  });

  // En dernier : un transport imposé l'emporte ensuite sur la configuration.
  it("laisse la priorité à definirMailer", () => {
    configurer();
    definirMailer(mailerConsole);
    expect(obtenirMailer()).toBe(mailerConsole);
  });
});
