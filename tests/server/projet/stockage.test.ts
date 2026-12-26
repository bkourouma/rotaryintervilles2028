import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  assainirNom,
  avecFichier,
  definirStockage,
  effacerFichier,
  enregistrerFichier,
  ErreurStockage,
  extensionAdmise,
  lireEnvoi,
  memeOrigine,
  MESSAGES_FICHIER,
  messageTropGros,
  obtenirStockage,
  reponseTelechargement,
  TAILLE_MAX_DOCUMENT,
  TAILLE_MAX_PIECE_JOINTE,
  TYPES_FICHIER,
} from "@/server/projet/stockage";

let dossier: string;

beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "daloa-stockage-"));
  vi.stubEnv("STORAGE_DIR", dossier);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(dossier, { recursive: true, force: true });
});

// --- Contenus fictifs ---

type EntreeZip = { nom: string; contenu?: string | Buffer; brut?: boolean; drapeaux?: number };

/** Archive ZIP minimale ; `brut` : sans compression. */
function zip(entrees: EntreeZip[]): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let position = 0;
  for (const { nom, contenu = "x", brut = false, drapeaux = 0 } of entrees) {
    const donnees = Buffer.from(contenu as string);
    const compressees = brut ? donnees : deflateRawSync(donnees);
    const champs = Buffer.alloc(26);
    champs.writeUInt16LE(20, 0);
    champs.writeUInt16LE(drapeaux, 2);
    champs.writeUInt16LE(brut ? 0 : 8, 4);
    champs.writeUInt32LE(compressees.length, 14);
    champs.writeUInt32LE(donnees.length, 18);
    champs.writeUInt16LE(Buffer.byteLength(nom), 22);
    const locale = Buffer.concat([Buffer.from("PK\x03\x04"), champs, Buffer.from(nom), compressees]);
    const fin = Buffer.alloc(14);
    fin.writeUInt32LE(position, 10);
    centrales.push(
      Buffer.concat([Buffer.from("PK\x01\x02"), Buffer.from([20, 0]), champs, fin, Buffer.from(nom)]),
    );
    locales.push(locale);
    position += locale.length;
  }
  const repertoire = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.write("PK\x05\x06", "latin1");
  fin.writeUInt16LE(entrees.length, 8);
  fin.writeUInt16LE(entrees.length, 10);
  fin.writeUInt32LE(repertoire.length, 12);
  fin.writeUInt32LE(position, 16);
  return Buffer.concat([...locales, repertoire, fin]);
}

const PARTIES = { docx: "word/document.xml", xlsx: "xl/workbook.xml", pptx: "ppt/presentation.xml" };
const manifeste = (type: string) =>
  `<Types><Override PartName="/p.xml" ContentType="${type}"/></Types>`;
const ooxml = (extension: keyof typeof PARTIES, type?: string, autres: EntreeZip[] = []) =>
  zip([
    {
      nom: "[Content_Types].xml",
      contenu: manifeste(type ?? `${TYPES_FICHIER[extension].mime}.main+xml`),
    },
    { nom: "_rels/.rels" },
    { nom: PARTIES[extension] },
    ...autres,
  ]);
const odf = (extension: "odt" | "ods" | "odp", autres: EntreeZip[] = []) =>
  zip([
    { nom: "mimetype", contenu: TYPES_FICHIER[extension].mime, brut: true },
    { nom: "content.xml" },
    { nom: "META-INF/manifest.xml" },
    ...autres,
  ]);

const PDF = Buffer.from("%PDF-1.7\n1 0 obj\nendobj\ntrailer\n%%EOF\n");
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  Buffer.from("IHDR"),
  Buffer.alloc(13),
]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = Buffer.from("RIFF\x10\0\0\0WEBPVP8 ", "latin1");
const TEXTE = Buffer.from("commission;libellé\r\nTransport;Essai fictif\r\n");

const CONTENUS: Record<string, Buffer> = {
  pdf: PDF,
  jpg: JPEG,
  jpeg: JPEG,
  png: PNG,
  webp: WEBP,
  docx: ooxml("docx"),
  xlsx: ooxml("xlsx"),
  pptx: ooxml("pptx"),
  odt: odf("odt"),
  ods: odf("ods"),
  odp: odf("odp"),
  txt: TEXTE,
  csv: TEXTE,
};

const deposer = (nom: string, contenu: Uint8Array, tailleMax = TAILLE_MAX_PIECE_JOINTE) =>
  enregistrerFichier({ nom, contenu, tailleMax });
const refus = (message: string) => ({ name: "ErreurMetier", champ: "fichier", message });

describe("type réel du fichier", () => {
  it("a un contenu d'essai pour chaque type admis", () => {
    expect(Object.keys(CONTENUS).sort()).toEqual(Object.keys(TYPES_FICHIER).sort());
  });

  it.each(Object.entries(CONTENUS))("accepte un vrai .%s", async (extension, contenu) => {
    const fichier = await deposer(`Pièce.${extension.toUpperCase()}`, contenu);
    expect(fichier).toEqual({
      nomStockage: expect.stringMatching(/^[0-9a-f]{32}$/),
      nomOrigine: `Pièce.${extension.toUpperCase()}`,
      typeMime: TYPES_FICHIER[extension as keyof typeof TYPES_FICHIER].mime,
      tailleOctets: contenu.length,
      empreinte: createHash("sha256").update(contenu).digest("hex"),
    });
    expect(readdirSync(dossier)).toEqual([fichier.nomStockage]);
    expect(readFileSync(join(dossier, fichier.nomStockage)).equals(contenu)).toBe(true);
  });

  // Chaque contenu n'est admis que sous sa propre extension.
  it.each(Object.keys(CONTENUS))("refuse tout autre contenu sous .%s", async (extension) => {
    const memeType = (a: string, b: string) =>
      a === b || [a, b].every((e) => e.startsWith("jp")) || [a, b].every((e) => /txt|csv/.test(e));
    for (const [autre, contenu] of Object.entries(CONTENUS)) {
      if (memeType(extension, autre)) continue;
      await expect(deposer(`x.${extension}`, contenu), autre).rejects.toMatchObject(
        refus(MESSAGES_FICHIER.CONTENU_REFUSE),
      );
    }
    expect(readdirSync(dossier)).toEqual([]);
  });

  const quelconque = zip([{ nom: "a.txt" }, { nom: "b/c.exe" }]);
  const macro = "application/vnd.ms-word.document.macroEnabled.main+xml";
  it.each<[string, string, Buffer]>([
    ["ZIP quelconque", "x.docx", quelconque],
    ["ZIP quelconque", "x.odt", quelconque],
    ["ZIP aux bons noms, sans manifeste valable", "x.docx", ooxml("docx", "text/plain")],
    ["document à macros", "x.docx", ooxml("docx", macro)],
    [
      "projet VBA caché",
      "x.docx",
      ooxml("docx", undefined, [{ nom: "word/vbaProject.bin" }]),
    ],
    ["macros OpenDocument", "x.odt", odf("odt", [{ nom: "Basic/script-lc.xml" }])],
    [
      "entrée en double",
      "x.docx",
      ooxml("docx", undefined, [{ nom: "[content_types].xml", contenu: "autre" }]),
    ],
    [
      "entrée chiffrée",
      "x.docx",
      ooxml("docx", undefined, [{ nom: "secret", drapeaux: 1 }]),
    ],
    [
      "manifeste démesuré une fois décompressé",
      "x.docx",
      zip([
        {
          nom: "[Content_Types].xml",
          contenu:
            manifeste(`${TYPES_FICHIER.docx.mime}.main+xml`) + " ".repeat(2 * 1024 * 1024),
        },
        { nom: "_rels/.rels" },
        { nom: PARTIES.docx },
      ]),
    ],
    ["octets ajoutés après l'archive", "x.docx", Buffer.concat([ooxml("docx"), PDF])],
    ["octets ajoutés avant l'archive", "x.docx", Buffer.concat([PDF, ooxml("docx")])],
    ["archive tronquée", "x.docx", ooxml("docx").subarray(0, 60)],
    ["quatre octets", "x.docx", Buffer.from("PK\x03\x04")],
    ["PDF tronqué", "x.pdf", Buffer.from("%PDF-1.7\n1 0 obj")],
    ["PDF précédé d'autre chose", "x.pdf", Buffer.concat([Buffer.from("<html>"), PDF])],
    ["exécutable", "x.txt", Buffer.from("MZ\x90\0\x03\0", "latin1")],
  ])("refuse : %s (%s)", async (_cas, nom, contenu) => {
    await expect(deposer(nom, contenu)).rejects.toMatchObject(
      refus(MESSAGES_FICHIER.CONTENU_REFUSE),
    );
    expect(readdirSync(dossier)).toEqual([]);
  });

  it("accepte un CSV en Windows-1252", async () => {
    await expect(deposer("x.csv", Buffer.from("libell\xe9;1", "latin1"))).resolves.toBeDefined();
  });

  it.each(["x.exe", "x.pdf.exe", "x.docm", "x.doc", "x.svg", "x.html", "x.zip", "pdf", "x.", ""])(
    "refuse l'extension de « %s »",
    async (nom) => {
      await expect(deposer(nom, PDF)).rejects.toMatchObject(refus(MESSAGES_FICHIER.TYPE_REFUSE));
    },
  );

  it("ne prend pas une propriété héritée pour une extension", () => {
    expect(extensionAdmise("x.constructor")).toBeNull();
    expect(extensionAdmise("x.PDF")).toBe("pdf");
  });

  it("borne la taille", async () => {
    const juste = Buffer.concat([PDF, Buffer.alloc(100 - PDF.length, "\n")]);
    await expect(deposer("x.pdf", juste, 100)).resolves.toMatchObject({ tailleOctets: 100 });
    await expect(deposer("x.pdf", Buffer.concat([juste, Buffer.from("\n")]), 100)).rejects.toMatchObject(
      refus(messageTropGros(100)),
    );
    await expect(deposer("x.pdf", Buffer.alloc(0))).rejects.toMatchObject(
      refus(MESSAGES_FICHIER.VIDE),
    );
    expect(messageTropGros(TAILLE_MAX_PIECE_JOINTE)).toContain("10 Mo");
    expect(messageTropGros(TAILLE_MAX_DOCUMENT)).toContain("25 Mo");
  });
});

describe("nom d'origine", () => {
  it.each([
    ["Reçu n° 12 (été).pdf", "Reçu n° 12 (été).pdf"],
    ["../../etc/passwd.pdf", "passwd.pdf"],
    ["C:\\Users\\x\\note.pdf", "note.pdf"],
    ["a\r\nSet-Cookie: b.pdf", "aSet-Cookie_ b.pdf"],
    ["facture\u202Efdp.exe", "facturefdp.exe"],
    ['a"b<c>|d?.pdf', "a_b_c__d_.pdf"],
    ["  ..secret.pdf. ", "secret.pdf"],
    ["nul.pdf", "_nul.pdf"],
    ["CON.x.pdf", "_CON.x.pdf"],
    [".pdf", "pdf"],
    ["\uD800.pdf", "pdf"],
    ["", "document"],
    ["..", "document"],
    ["e\u0301.pdf", "\u00e9.pdf"],
  ])("assainit %j", (nom, attendu) => {
    expect(assainirNom(nom)).toBe(attendu);
  });

  it("borne la longueur en gardant l'extension, sans couper un caractère", () => {
    const court = assainirNom(`${"é".repeat(500)}.pdf`);
    expect(court).toHaveLength(120);
    expect(court.endsWith("é.pdf")).toBe(true);
    expect(assainirNom(`${"𝒜".repeat(500)}.pdf`).isWellFormed()).toBe(true);
    expect(assainirNom(assainirNom("  a:b .pdf"))).toBe(assainirNom("  a:b .pdf"));
  });
});

describe("disque", () => {
  it.each(["../x", "..", "/etc/passwd", "a/b", "C:\\x", "", "A".repeat(32), "0".repeat(31), "0".repeat(33), `${"0".repeat(32)}\n`])(
    "refuse le nom de stockage %j",
    async (nom) => {
      const stockage = obtenirStockage();
      await expect(stockage.lire(nom)).rejects.toThrow(ErreurStockage);
      await expect(stockage.supprimer(nom)).rejects.toThrow(ErreurStockage);
      await expect(stockage.ecrire(nom, PDF)).rejects.toThrow(ErreurStockage);
    },
  );

  it("n'écrase jamais un fichier, et supprime sans se plaindre d'une absence", async () => {
    const stockage = obtenirStockage();
    const nom = "0".repeat(32);
    await stockage.ecrire(nom, PDF);
    await expect(stockage.ecrire(nom, PNG)).rejects.toMatchObject({ code: "EEXIST" });
    expect(readFileSync(join(dossier, nom)).equals(PDF)).toBe(true);
    await stockage.supprimer(nom);
    await stockage.supprimer(nom);
    expect(await stockage.lire(nom)).toBeNull();
  });

  it.each(["public", "./public/prive", "public/..prive", "PUBLIC/x", ".next/x"])(
    "refuse STORAGE_DIR=%s, sans rien créer",
    async (valeur) => {
      // Sous Linux, « PUBLIC » est un autre dossier que « public ».
      if (valeur === "PUBLIC/x" && process.platform !== "win32") return;
      vi.stubEnv("STORAGE_DIR", valeur);
      await expect(obtenirStockage().lire("0".repeat(32))).rejects.toThrow(ErreurStockage);
      if (valeur !== "public") expect(existsSync(valeur)).toBe(false);
    },
  );

  it("refuse un lien qui mène sous public/", async () => {
    const lien = join(dossier, "lien");
    symlinkSync(join(process.cwd(), "public"), lien, "junction");
    vi.stubEnv("STORAGE_DIR", lien);
    await expect(obtenirStockage().lire("0".repeat(32))).rejects.toThrow(ErreurStockage);
  });

  it("efface le fichier si l'enregistrement en base échoue", async () => {
    const recu = { nom: "x.pdf", contenu: PDF, tailleMax: 1000 };
    await expect(
      avecFichier(recu, async () => {
        expect(readdirSync(dossier)).toHaveLength(1);
        throw new Error("panne fictive");
      }),
    ).rejects.toThrow("panne fictive");
    expect(readdirSync(dossier)).toEqual([]);
    expect(await avecFichier(recu, async ({ nomOrigine }) => nomOrigine)).toBe("x.pdf");
    expect(readdirSync(dossier)).toHaveLength(1);
  });

  it("signale un effacement impossible sans lever", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await effacerFichier("../x")).toBe(false);
    expect(journal).toHaveBeenCalledOnce();
  });

  it("accepte un autre support", async () => {
    const disque = obtenirStockage();
    const memoire = new Map<string, Uint8Array>();
    definirStockage({
      ecrire: async (nom, contenu) => void memoire.set(nom, contenu),
      lire: async () => null,
      supprimer: async (nom) => void memoire.delete(nom),
    });
    try {
      const { nomStockage } = await deposer("x.pdf", PDF);
      expect([...memoire.keys()]).toEqual([nomStockage]);
      expect(readdirSync(dossier)).toEqual([]);
    } finally {
      definirStockage(disque);
    }
  });
});

describe("téléchargement", () => {
  it("renvoie le fichier en pièce jointe, sans cache ni interprétation", async () => {
    const fichier = await deposer("Reçu d'été 100%.pdf", PDF);
    const reponse = await reponseTelechargement(fichier);
    expect(reponse.status).toBe(200);
    expect(Object.fromEntries(reponse.headers)).toEqual({
      "content-type": "application/pdf",
      "content-length": String(PDF.length),
      "content-disposition":
        "attachment; filename=\"Recu d'ete 100_.pdf\"; filename*=UTF-8''Re%C3%A7u%20d%27%C3%A9t%C3%A9%20100%25.pdf",
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-origin",
    });
    expect(Buffer.from(await reponse.arrayBuffer()).equals(PDF)).toBe(true);
    // Le fichier est refermé : il peut être effacé, même sous Windows.
    expect(await effacerFichier(fichier.nomStockage)).toBe(true);
    expect(readdirSync(dossier)).toEqual([]);
  });

  it("ne fait confiance ni au type ni au nom enregistrés", async () => {
    const { nomStockage } = await deposer("x.pdf", PDF);
    const reponse = await reponseTelechargement({
      nomStockage,
      nomOrigine: '../a"\r\nX-Test: 1.pdf',
      typeMime: "text/html",
    });
    expect(reponse.headers.get("content-type")).toBe("application/octet-stream");
    expect(reponse.headers.get("x-test")).toBeNull();
    expect(reponse.headers.get("content-disposition")).toMatch(/^attachment; filename="[^"]*"; /);
    await reponse.body?.cancel();
  });

  it("répond 404 si le fichier manque", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reponse = await reponseTelechargement({
      nomStockage: "0".repeat(32),
      nomOrigine: "x.pdf",
      typeMime: "application/pdf",
    });
    expect(reponse.status).toBe(404);
    expect(await reponse.json()).toMatchObject({ ok: false });
  });
});

describe("envoi", () => {
  const URL_ENVOI = "https://site.test/api/projet/essai";
  const requete = (corps: BodyInit, entetes: Record<string, string> = {}) =>
    new Request(URL_ENVOI, {
      method: "POST",
      body: corps,
      headers: entetes,
      duplex: "half",
    } as RequestInit);
  const formulaire = (...fichiers: [string, Uint8Array][]) => {
    const donnees = new FormData();
    for (const [nom, contenu] of fichiers) {
      donnees.append("fichier", new File([new Uint8Array(contenu)], nom));
    }
    donnees.append("etiquettes", "a");
    donnees.append("etiquettes", "b");
    return donnees;
  };
  const echec = async (envoi: Awaited<ReturnType<typeof lireEnvoi>>) => {
    if (envoi.ok) throw new Error("refus attendu");
    return [envoi.reponse.status, (await envoi.reponse.json()).erreurs];
  };

  it("lit le fichier et les autres champs", async () => {
    const envoi = await lireEnvoi(requete(formulaire(["été.pdf", PDF])), 1000);
    if (!envoi.ok) throw new Error("envoi attendu");
    expect(envoi.fichier.nom).toBe("été.pdf");
    expect(Buffer.from(envoi.fichier.contenu).equals(PDF)).toBe(true);
    expect(envoi.champs.getAll("etiquettes")).toEqual(["a", "b"]);
    expect(envoi.champs.has("fichier")).toBe(false);
  });

  it("refuse avant de lire si la taille annoncée est trop grande", async () => {
    const lecture = vi.fn();
    const corps = new ReadableStream({ pull: lecture }, { highWaterMark: 0 });
    const envoi = await lireEnvoi(
      requete(corps, {
        "content-type": "multipart/form-data; boundary=x",
        "content-length": String(TAILLE_MAX_DOCUMENT * 2),
      }),
      TAILLE_MAX_DOCUMENT,
    );
    expect(await echec(envoi)).toEqual([
      413,
      { fichier: [messageTropGros(TAILLE_MAX_DOCUMENT)] },
    ]);
    expect(lecture).not.toHaveBeenCalled();
  });

  it("interrompt un corps plus long que la limite, sans taille annoncée", async () => {
    const morceau = new Uint8Array(64 * 1024);
    let envoyes = 0;
    const entete = Buffer.from(
      '--x\r\nContent-Disposition: form-data; name="fichier"; filename="a.pdf"\r\n\r\n',
    );
    const corps = new ReadableStream({
      pull(controleur) {
        if (envoyes === 0) controleur.enqueue(new Uint8Array(entete));
        // Sans interruption, ce flux ne finirait jamais.
        if (envoyes > 10_000) return controleur.error(new Error("jamais interrompu"));
        envoyes += 1;
        controleur.enqueue(morceau);
      },
    });
    const envoi = await lireEnvoi(
      requete(corps, { "content-type": "multipart/form-data; boundary=x" }),
      1024 * 1024,
    );
    expect(await echec(envoi)).toEqual([413, { fichier: [messageTropGros(1024 * 1024)] }]);
    expect(envoyes).toBeLessThan(30);
  });

  it("refuse un fichier trop gros, absent, multiple, ou un corps invalide", async () => {
    const lire = async (corps: BodyInit, entetes = {}, max = 1000) =>
      echec(await lireEnvoi(requete(corps, entetes), max));
    expect(await lire(formulaire(["x.pdf", PDF]), {}, 10)).toEqual([
      413,
      { fichier: [messageTropGros(10)] },
    ]);
    expect(await lire(formulaire())).toEqual([400, { fichier: ["Choisissez un fichier."] }]);
    expect(await lire(formulaire(["x.pdf", PDF], ["y.pdf", PDF]))).toEqual([
      400,
      { fichier: ["Envoyez un seul fichier à la fois."] },
    ]);
    const type = { "content-type": "multipart/form-data; boundary=x" };
    expect((await lire("n'importe quoi", type))[0]).toBe(400);
    expect((await lire("{}", { "content-type": "application/json" }))[0]).toBe(400);
  });

  it.each<[string, Record<string, string>, boolean]>([
    ["même site", { origin: "https://site.test", host: "site.test" }, true],
    [
      "derrière un proxy",
      { origin: "https://site.test", host: "interne:3000", "x-forwarded-host": "site.test" },
      true,
    ],
    ["autre site", { origin: "https://autre.test", host: "site.test" }, false],
    ["autre port", { origin: "https://site.test:8443", host: "site.test" }, false],
    ["origine opaque", { origin: "null", host: "site.test" }, false],
    ["sans origine", { host: "site.test" }, false],
    [
      "sous-domaine voisin",
      { origin: "https://site.test", host: "site.test", "sec-fetch-site": "same-site" },
      false,
    ],
  ])("contrôle l'origine : %s", (_cas, entetes, attendu) => {
    expect(memeOrigine(new Request(URL_ENVOI, { method: "POST", headers: entetes }))).toBe(attendu);
  });
});
