// Lien wa.me, choix du prestataire et adaptateur Meta. Aucun appel réseau réel.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  definirWhatsApp,
  ErreurWhatsApp,
  obtenirWhatsApp,
  type MessageModeleWhatsApp,
} from "@/server/communication/whatsapp";
import { lienWhatsApp } from "@/server/communication/whatsapp/lien";

const NUMERO = "+2250700000000";
const JETON = "jeton-fictif";
const MESSAGE: MessageModeleWhatsApp = {
  destinataire: NUMERO,
  modele: "rappel_fictif",
  langue: "fr",
  parametres: ["Awa Fictive", "70 000 FCFA"],
};

const appel = vi.fn<typeof fetch>();
const json = (corps: unknown, status = 200) => Response.json(corps, { status });
const accepte = () => json({ messages: [{ id: "wamid.FICTIF" }] });

beforeEach(() => {
  appel.mockReset();
  vi.stubGlobal("fetch", appel);
  vi.stubEnv("WHATSAPP_PROVIDER", "meta");
  vi.stubEnv("WHATSAPP_TOKEN", JETON);
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "100000000000001");
  vi.stubEnv("WHATSAPP_API_VERSION", "");
});
afterEach(() => {
  definirWhatsApp(undefined);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const envoyer = (surcharges: Partial<MessageModeleWhatsApp> = {}) =>
  obtenirWhatsApp()!.envoyerModele({ ...MESSAGE, ...surcharges });

async function echec(surcharges: Partial<MessageModeleWhatsApp> = {}): Promise<ErreurWhatsApp> {
  const erreur = await envoyer(surcharges).catch((e: unknown) => e);
  expect(erreur).toBeInstanceOf(ErreurWhatsApp);
  return erreur as ErreurWhatsApp;
}

describe("lienWhatsApp", () => {
  it("retire le « + » et encode tout le message", () => {
    const texte = "Bonjour Awa & Koffi,\nreste dû : 70 000 F ? 50 % #1 é 🎉 https://a.test/?x=1&y=2";
    const lien = lienWhatsApp(NUMERO, texte);
    expect(lien).toMatch(/^https:\/\/wa\.me\/2250700000000\?text=[\w.!~*'()%-]+$/);
    const url = new URL(lien);
    expect([...url.searchParams]).toEqual([["text", texte]]);
    expect(url.hash).toBe("");
    expect(lienWhatsApp(NUMERO, "a b\nc+d")).toBe(
      "https://wa.me/2250700000000?text=a%20b%0Ac%2Bd",
    );
  });

  it("supporte un émoji tronqué", () => {
    expect(lienWhatsApp(NUMERO, "🎉".slice(0, 1))).toContain("text=%EF%BF%BD");
  });

  it.each([
    "",
    "2250700000000",
    "0700000000",
    "+225 07 00 00 00 00",
    "+22507000000",
    "+0700000000",
    "+2250700000000/../x",
    "+2250700000000\n",
  ])("refuse %j sans citer le numéro", (numero) => {
    expect(() => lienWhatsApp(numero, "Bonjour")).toThrow(
      /^Numéro WhatsApp invalide : E\.164 attendu\.$/,
    );
  });
});

describe("obtenirWhatsApp", () => {
  it.each([
    ["sans prestataire", { WHATSAPP_PROVIDER: "" }],
    ["prestataire inconnu", { WHATSAPP_PROVIDER: "autre" }],
    ["sans jeton", { WHATSAPP_TOKEN: " " }],
    ["jeton illisible", { WHATSAPP_TOKEN: "a\nb" }],
    ["sans identifiant de numéro", { WHATSAPP_PHONE_NUMBER_ID: "" }],
    ["identifiant qui sortirait du chemin", { WHATSAPP_PHONE_NUMBER_ID: "1/../2" }],
    ["version illisible", { WHATSAPP_API_VERSION: "27/x" }],
  ])("%s : null, sans planter", (_, variables) => {
    for (const [nom, valeur] of Object.entries(variables)) vi.stubEnv(nom, valeur);
    expect(obtenirWhatsApp()).toBeNull();
  });

  it("rend l'adaptateur configuré, ou le remplaçant des tests", () => {
    expect(obtenirWhatsApp()).not.toBeNull();
    definirWhatsApp(null);
    expect(obtenirWhatsApp()).toBeNull();
  });
});

describe("envoi d'un modèle par Meta", () => {
  it("envoie la demande documentée et rend l'identifiant", async () => {
    appel.mockResolvedValue(accepte());
    await expect(envoyer()).resolves.toEqual({ identifiant: "wamid.FICTIF" });

    expect(appel).toHaveBeenCalledOnce();
    const [url, options] = appel.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v27.0/100000000000001/messages");
    expect(options).toMatchObject({ method: "POST", redirect: "manual" });
    expect(options!.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(options!.headers).get("authorization")).toBe(`Bearer ${JETON}`);
    expect(JSON.parse(options!.body as string)).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: NUMERO,
      type: "template",
      template: {
        name: "rappel_fictif",
        language: { code: "fr" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Awa Fictive" },
              { type: "text", text: "70 000 FCFA" },
            ],
          },
        ],
      },
    });
  });

  it("respecte WHATSAPP_API_VERSION", async () => {
    vi.stubEnv("WHATSAPP_API_VERSION", "v28.0");
    appel.mockResolvedValue(accepte());
    await envoyer();
    expect(appel.mock.calls[0][0]).toContain("/v28.0/");
  });

  it("aplatit les espaces refusés par Meta et omet un corps sans variable", async () => {
    appel.mockImplementation(async () => accepte());
    await envoyer({ parametres: [" un\n\ndeux\ttrois      quatre "] });
    await envoyer({ parametres: [] });
    const modeles = appel.mock.calls.map(([, o]) => JSON.parse(o!.body as string).template);
    expect(modeles[0].components[0].parameters).toEqual([
      { type: "text", text: "un deux trois quatre" },
    ]);
    expect(modeles[1]).not.toHaveProperty("components");
  });

  it("n'appelle pas Meta pour un numéro invalide ou une variable vide", async () => {
    expect(await echec({ destinataire: "0700000000" })).toMatchObject({
      nature: "DEFINITIVE",
      code: "NUMERO_INVALIDE",
    });
    expect(await echec({ parametres: ["Awa", " \n"] })).toMatchObject({
      nature: "DEFINITIVE",
      code: "PARAMETRE_VIDE",
    });
    expect(appel).not.toHaveBeenCalled();
  });

  it.each([
    [400, 130429, "TEMPORAIRE"],
    [400, 131056, "TEMPORAIRE"],
    [429, 80007, "TEMPORAIRE"],
    [500, 131000, "TEMPORAIRE"],
    [503, 131016, "TEMPORAIRE"],
    [401, 190, "DEFINITIVE"],
    [400, 131048, "DEFINITIVE"],
    [404, 132001, "DEFINITIVE"],
    [500, 1, "DEFINITIVE"],
  ])("HTTP %i, code %i : %s", async (http, code, nature) => {
    appel.mockResolvedValue(
      json({ error: { code, message: `refus pour ${NUMERO}`, fbtrace_id: "trace" } }, http),
    );
    expect(await echec()).toMatchObject({ nature, code: `META_${code}` });
  });

  it.each([
    [429, "TEMPORAIRE", "HTTP_429"],
    [302, "DEFINITIVE", "HTTP_302"],
    [403, "DEFINITIVE", "HTTP_403"],
    [502, "DEFINITIVE", "ISSUE_INCONNUE_HTTP_502"],
  ])("HTTP %i sans code d'erreur : %s", async (http, nature, code) => {
    appel.mockResolvedValue(new Response(`<p>${NUMERO}</p>`, { status: http }));
    expect(await echec()).toMatchObject({ nature, code });
  });

  it.each([
    ["corps illisible", () => new Response("<html>")],
    ["sans identifiant", () => json({ messages: [] })],
    ["corps vide", () => json(null)],
  ])("accepté mais %s : issue inconnue, jamais retentée", async (_, reponse) => {
    appel.mockResolvedValue(reponse());
    expect(await echec()).toMatchObject({ nature: "DEFINITIVE", code: "ISSUE_INCONNUE_REPONSE" });
  });

  it("délai dépassé, avant ou pendant la réponse : jamais retenté", async () => {
    const delai = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      return AbortSignal.abort(new DOMException("Délai", "TimeoutError"));
    });
    appel.mockImplementationOnce(async (_, options) => {
      options!.signal!.throwIfAborted();
      return accepte();
    });
    expect(await echec()).toMatchObject({ nature: "DEFINITIVE", code: "ISSUE_INCONNUE_DELAI" });

    appel.mockResolvedValueOnce(
      new Response(
        new ReadableStream({
          start: (flux) => flux.error(new DOMException("Délai", "TimeoutError")),
        }),
      ),
    );
    expect(await echec()).toMatchObject({ nature: "DEFINITIVE", code: "ISSUE_INCONNUE_DELAI" });
    expect(delai).toHaveBeenCalledWith(15_000);
  });

  it.each([
    ["ENOTFOUND", "TEMPORAIRE", "CONNEXION_IMPOSSIBLE"],
    ["ECONNREFUSED", "TEMPORAIRE", "CONNEXION_IMPOSSIBLE"],
    ["UND_ERR_CONNECT_TIMEOUT", "TEMPORAIRE", "CONNEXION_IMPOSSIBLE"],
    ["ECONNRESET", "DEFINITIVE", "ISSUE_INCONNUE_RESEAU"],
    ["UND_ERR_SOCKET", "DEFINITIVE", "ISSUE_INCONNUE_RESEAU"],
  ])("réseau, %s : %s", async (cause, nature, code) => {
    appel.mockRejectedValue(
      new TypeError("fetch failed", { cause: Object.assign(new Error(NUMERO), { code: cause }) }),
    );
    expect(await echec()).toMatchObject({ nature, code });
  });

  it("ne laisse ni numéro, ni jeton, ni réponse brute dans l'erreur ou la console", async () => {
    const consoles = (["log", "info", "warn", "error"] as const).map((methode) =>
      vi.spyOn(console, methode).mockImplementation(() => {}),
    );
    appel.mockResolvedValueOnce(
      json({ error: { code: "131026 +2250700000000", message: `détail ${NUMERO}` } }, 400),
    );
    appel.mockRejectedValueOnce(new TypeError(`échec ${NUMERO} ${JETON}`));
    for (const erreur of [await echec(), await echec()]) {
      const visible = `${erreur.stack} ${JSON.stringify(erreur)} ${String(erreur.cause)}`;
      expect(visible).not.toMatch(/0700000000|jeton-fictif|détail/);
    }
    for (const espion of consoles) expect(espion).not.toHaveBeenCalled();
  });
});
