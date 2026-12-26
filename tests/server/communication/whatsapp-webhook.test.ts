import { administrateur, viderCommunication } from "./helpers";

import { createHmac, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, HEAD, POST } from "@/app/api/communication/whatsapp/route";
import { signatureValide } from "@/server/communication/whatsapp/webhook";
import { db } from "@/server/db";

const URL_WEBHOOK = "http://localhost/api/communication/whatsapp";
const NUMERO = "2250700000000";
const SECRET = randomBytes(16).toString("hex");
const JETON = randomBytes(32).toString("hex");

const consoles = (["log", "info", "warn", "error"] as const).map((methode) =>
  vi.spyOn(console, methode),
);

beforeEach(async () => {
  vi.stubEnv("WHATSAPP_APP_SECRET", SECRET);
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", JETON);
  for (const espion of consoles) espion.mockReset().mockImplementation(() => {});
  await viderCommunication();
});
afterEach(() => {
  vi.unstubAllEnvs();
  for (const espion of consoles) expect(espion).not.toHaveBeenCalled();
});

// --- Fabriques ---

const signer = (corps: string | Uint8Array, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(corps).digest("hex")}`;

function poster(corps: BodyInit, signature: string | null, enTetes: Record<string, string> = {}) {
  return POST(
    new Request(URL_WEBHOOK, {
      method: "POST",
      body: corps,
      headers: { ...(signature && { "x-hub-signature-256": signature }), ...enTetes },
      // Exigé par Node pour un corps en flux.
      ...(corps instanceof ReadableStream && { duplex: "half" }),
    }),
  );
}

type Statut = [id: string, status: string, secondes: number];

const notification = (...statuts: Statut[]) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: "0",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: { display_phone_number: NUMERO, phone_number_id: "100000000000001" },
            contacts: [{ profile: { name: "Nom Fictif" }, wa_id: NUMERO }],
            statuses: statuts.map(([id, status, secondes]) => ({
              id,
              status,
              timestamp: String(secondes),
              recipient_id: NUMERO,
              ...(status === "failed" && { errors: [{ code: 131026, title: "Fictif" }] }),
            })),
          },
        },
      ],
    },
  ],
});

/** Notification authentique : la réponse est toujours un 200 vide. */
async function recevoir(contenu: unknown): Promise<void> {
  const corps = JSON.stringify(contenu);
  const reponse = await poster(corps, signer(corps));
  expect(reponse.status).toBe(200);
  expect(await reponse.text()).toBe("");
}

async function semer(...identifiants: string[]): Promise<void> {
  const { id: auteurId } = await administrateur();
  await db.campagne.create({
    data: {
      nom: "Campagne fictive",
      canal: "WHATSAPP",
      modeWhatsApp: "API",
      categorie: "PRATIQUE",
      corps: "Bonjour",
      typeCible: "INSCRITS",
      filtres: {},
      auteurId,
      destinataires: {
        create: identifiants.map((identifiantExterne, rang) => ({
          cle: `+22507000000${10 + rang}`,
          nomAffiche: "Destinataire Fictif",
          variables: {},
          statut: "ENVOYE" as const,
          identifiantExterne,
        })),
      },
    },
  });
}

async function livraison(identifiantExterne: string) {
  const { statutLivraison, livraisonLe } = await db.destinataireCampagne.findUniqueOrThrow({
    where: { identifiantExterne },
  });
  return [statutLivraison, livraisonLe && livraisonLe.getTime() / 1000];
}

// --- Abonnement ---

describe("GET, vérification de l'abonnement", () => {
  const verifier = (parametres: Record<string, string>) =>
    GET(new Request(`${URL_WEBHOOK}?${new URLSearchParams(parametres)}`));
  const demande = (surcharges: Record<string, string> = {}) => ({
    "hub.mode": "subscribe",
    "hub.verify_token": JETON,
    "hub.challenge": "1158201444",
    ...surcharges,
  });

  it("renvoie le défi en texte brut", async () => {
    const reponse = verifier(demande());
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(reponse.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await reponse.text()).toBe("1158201444");
  });

  it.each([
    ["jeton faux", demande({ "hub.verify_token": `${JETON}x` })],
    ["jeton vide", demande({ "hub.verify_token": "" })],
    ["sans paramètre", {}],
    ["autre mode", demande({ "hub.mode": "unsubscribe" })],
    ["défi qui n'en est pas un", demande({ "hub.challenge": "<script>" })],
    ["défi vide", demande({ "hub.challenge": "" })],
  ])("refuse : %s", async (_, parametres) => {
    const reponse = verifier(parametres);
    expect(reponse.status).toBe(401);
    expect(await reponse.text()).toBe("");
  });

  it("refuse tout sans WHATSAPP_VERIFY_TOKEN, même un jeton vide", () => {
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", " ");
    expect(verifier(demande()).status).toBe(401);
    expect(verifier(demande({ "hub.verify_token": "" })).status).toBe(401);
    expect(verifier(demande({ "hub.verify_token": " " })).status).toBe(401);
  });

  it("exige un jeton d'au moins 32 caractères", () => {
    for (const [longueur, statut] of [[31, 401], [32, 200]]) {
      const jeton = "j".repeat(longueur);
      vi.stubEnv("WHATSAPP_VERIFY_TOKEN", jeton);
      expect(verifier(demande({ "hub.verify_token": jeton })).status).toBe(statut);
    }
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", undefined);
    expect(verifier(demande()).status).toBe(401);
  });

  it("ferme HEAD", () => {
    expect(HEAD().status).toBe(405);
  });
});

// --- Signature ---

describe("POST, signature et taille", () => {
  const corps = JSON.stringify(notification(["wamid.A", "delivered", 1000]));

  beforeEach(() => semer("wamid.A"));

  it.each([
    ["absente", null],
    ["d'un autre secret", signer(corps, "autre-secret")],
    ["d'un autre corps", signer(`${corps} `)],
    ["sans préfixe", signer(corps).slice(7)],
    ["en SHA-1", `sha1=${createHmac("sha1", SECRET).update(corps).digest("hex")}`],
    ["tronquée", signer(corps).slice(0, -2)],
    ["non hexadécimale", `sha256=${"z".repeat(64)}`],
  ])("refuse une signature %s, sans rien écrire", async (_, signature) => {
    const reponse = await poster(corps, signature);
    expect(reponse.status).toBe(401);
    expect(await reponse.text()).toBe("");
    expect(await livraison("wamid.A")).toEqual([null, null]);
  });

  it("refuse tout sans WHATSAPP_APP_SECRET, même signé avec un secret vide", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", " ");
    for (const secret of [SECRET, "", " "]) {
      expect((await poster(corps, signer(corps, secret))).status).toBe(401);
    }
    expect(await livraison("wamid.A")).toEqual([null, null]);
  });

  it("n'authentifie rien avec un secret vide", () => {
    const signature = createHmac("sha256", "").update(corps).digest();
    expect(signatureValide(Buffer.from(corps), signature, "")).toBe(false);
  });

  it("vérifie les octets reçus, sans les réencoder", async () => {
    // Échappement Unicode et espaces : l'analyse puis la réécriture les perdraient.
    const brut = corps.replace("Nom Fictif", "\\u00c9l\\u00e9onore Fictive").replace("{", "{ ");
    expect((await poster(brut, signer(brut))).status).toBe(200);
    expect(await livraison("wamid.A")).toEqual(["DISTRIBUE", 1000]);
    // Un octet qui n'est pas de l'UTF-8 ne se confond pas avec son remplaçant « � ».
    const octets = Buffer.from([0x7b, 0xff, 0x7d]);
    expect((await poster(octets, signer(octets.toString("utf8")))).status).toBe(401);
    expect((await poster(octets, signer(octets))).status).toBe(400);
  });

  it("refuse un corps annoncé trop gros sans le lire", async () => {
    const tire = vi.fn();
    const flux = new ReadableStream({ pull: tire }, { highWaterMark: 0 });
    const reponse = await poster(flux, signer(""), { "content-length": String(4 * 1024 * 1024) });
    expect(reponse.status).toBe(413);
    expect(tire).not.toHaveBeenCalled();
  });

  it("cesse de lire un corps trop gros dont la taille n'est pas annoncée", async () => {
    let morceaux = 0;
    const annule = vi.fn();
    const flux = new ReadableStream(
      {
        pull(controleur) {
          morceaux += 1;
          controleur.enqueue(new Uint8Array(1024 * 1024));
        },
        cancel: annule,
      },
      { highWaterMark: 0 },
    );
    expect((await poster(flux, signer(""))).status).toBe(413);
    expect(morceaux).toBe(4);
    expect(annule).toHaveBeenCalledOnce();
  });
});

// --- Statuts ---

describe("POST, statuts de livraison", () => {
  beforeEach(() => semer("wamid.A", "wamid.B"));

  it("suit la progression d'un message, à la date donnée par Meta", async () => {
    for (const [status, attendu] of [
      ["sent", "ENVOYE"],
      ["delivered", "DISTRIBUE"],
      ["read", "LU"],
    ] as const) {
      await recevoir(notification(["wamid.A", status, 1000]));
      expect(await livraison("wamid.A")).toEqual([attendu, 1000]);
    }
    expect(await livraison("wamid.B")).toEqual([null, null]);
  });

  it("ne change rien au rejeu, même avec une autre date", async () => {
    await recevoir(notification(["wamid.A", "delivered", 1000]));
    const avant = await db.destinataireCampagne.findMany();
    await recevoir(notification(["wamid.A", "delivered", 1000]));
    await recevoir(notification(["wamid.A", "delivered", 2000]));
    expect(await db.destinataireCampagne.findMany()).toEqual(avant);
  });

  // Toutes les permutations donnent le même résultat, en un ou plusieurs envois.
  it.each([
    [["sent", "delivered", "read"], "LU"],
    [["sent", "read", "delivered"], "LU"],
    [["delivered", "sent", "read"], "LU"],
    [["read", "sent", "delivered"], "LU"],
    [["delivered", "read", "sent"], "LU"],
    [["read", "delivered", "sent"], "LU"],
    [["sent", "failed"], "ECHEC"],
    [["failed", "sent"], "ECHEC"],
    [["failed", "delivered"], "DISTRIBUE"],
    [["delivered", "failed"], "DISTRIBUE"],
  ])("ordre %j : %s", async (ordre, attendu) => {
    const statuts = (id: string) => ordre.map((s, rang): Statut => [id, s, 1000 + rang]);
    for (const statut of statuts("wamid.A")) await recevoir(notification(statut));
    await recevoir(notification(...statuts("wamid.B")));
    expect((await livraison("wamid.A"))[0]).toBe(attendu);
    expect((await livraison("wamid.B"))[0]).toBe(attendu);
  });

  it("ne régresse pas quand les notifications arrivent en même temps", async () => {
    await Promise.all(
      ["read", "sent", "delivered", "failed", "sent", "read"].map((status) =>
        recevoir(notification(["wamid.A", status, 1000])),
      ),
    );
    expect(await livraison("wamid.A")).toEqual(["LU", 1000]);
  });

  it("ignore un message inconnu sans empêcher les autres, ni créer de ligne", async () => {
    await recevoir(notification(["wamid.INCONNU", "read", 1000], ["wamid.B", "read", 1000]));
    expect(await livraison("wamid.B")).toEqual(["LU", 1000]);
    expect(await db.destinataireCampagne.count()).toBe(2);
  });

  it("ne touche ni au statut d'envoi, ni aux coordonnées", async () => {
    await recevoir(notification(["wamid.A", "failed", 1000]));
    const ligne = await db.destinataireCampagne.findUniqueOrThrow({
      where: { identifiantExterne: "wamid.A" },
    });
    expect(ligne).toMatchObject({ statut: "ENVOYE", erreur: null, telephone: null });
    // Ni numéro, ni nom reçus de Meta.
    expect(JSON.stringify(ligne)).not.toMatch(/2250700000000|Nom Fictif/);
  });

  it.each([
    ["contenu vide", null],
    ["liste", []],
    ["autre objet", { ...notification(["wamid.A", "read", 1000]), object: "page" }],
    [
      "message reçu",
      {
        object: "whatsapp_business_account",
        entry: [{ changes: [{ field: "messages", value: { messages: [{ from: NUMERO }] } }] }],
      },
    ],
    ["statut inconnu", notification(["wamid.A", "played", 1000], ["wamid.A", "constructor", 1000])],
    ["structure abîmée", { object: "whatsapp_business_account", entry: [null, { changes: "x" }] }],
  ])("accuse réception sans rien écrire : %s", async (_, contenu) => {
    const avant = await db.destinataireCampagne.findMany();
    await recevoir(contenu);
    expect(await db.destinataireCampagne.findMany()).toEqual(avant);
  });

  it("lit les statuts valides malgré un élément abîmé", async () => {
    const contenu = notification(["wamid.A", "read", 1000]);
    const statuts: unknown[] = contenu.entry[0].changes[0].value.statuses;
    statuts.unshift(null, { id: 3 }, { id: "wamid.B", status: "read", timestamp: "demain" });
    await recevoir(contenu);
    expect(await livraison("wamid.A")).toEqual(["LU", 1000]);
    expect(await livraison("wamid.B")).toEqual([null, null]);
  });
});

it("base en panne : 500 pour que Meta renvoie, seul le type d'erreur est consigné", async () => {
  const panne = vi
    .spyOn(db.destinataireCampagne, "findMany")
    .mockRejectedValue(new Error(`échec pour ${NUMERO}`));
  const corps = JSON.stringify(notification(["wamid.A", "read", 1000]));
  const reponse = await poster(corps, signer(corps));
  panne.mockRestore();
  expect(reponse.status).toBe(500);
  expect(await reponse.text()).toBe("");
  const [, , , erreurs] = consoles;
  expect(erreurs.mock.calls).toEqual([["[whatsapp] Notification non traitée : Error"]]);
  erreurs.mockClear();
});
