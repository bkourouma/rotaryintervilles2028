import {
  envoi,
  fichiersStockes,
  image,
  profilEnBase,
  viderProfils,
} from "./helpers";
import { administrateur, compte, seConnecter, seDeconnecter } from "../projet/helpers";

import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET as annuaire } from "@/app/api/profils/annuaire/photo/[id]/route";
import { GET as publique } from "@/app/api/profils/photo/[id]/route";
import { POST } from "@/app/api/profils/photo/route";
import { db } from "@/server/db";
import { retirerMaPhoto } from "@/server/profils/actions/profils";
import { TAILLE_MAX_PHOTO } from "@/server/profils/constantes";
import { traiterPhoto } from "@/server/profils/image";
import { ENVOIS_MAX } from "@/server/profils/limite";
import { definirStockage, obtenirStockage } from "@/server/projet/stockage";

vi.mock("next/headers", async () => (await import("../projet/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProfils);

const lire = (route: typeof publique, id: string, taille?: string) =>
  route(new Request(`https://site.example.test/x${taille ? `?taille=${taille}` : ""}`), {
    params: Promise.resolve({ id }),
  });

const jpeg = () => image().jpeg().toBuffer();

async function envoyer(compteId?: string): Promise<string> {
  const reponse = await POST(envoi(await jpeg(), { compteId }));
  expect(reponse.status).toBe(201);
  return (await reponse.json()).photoId;
}

describe("traitement de l'image", () => {
  it("supprime EXIF et GPS, corrige l'orientation et recadre en carré", async () => {
    // Moitié gauche rouge, moitié droite bleue, orientation 6 : le rouge passe en haut.
    const source = await sharp({
      create: { width: 200, height: 100, channels: 3, background: "#0000ff" },
    })
      .composite([
        {
          input: { create: { width: 100, height: 100, channels: 3, background: "#ff0000" } },
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .withExif({
        IFD0: { Copyright: "Appareil fictif" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "6/1 52/1 0/1" },
      })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const avant = await sharp(source).metadata();
    expect(avant.exif).toBeDefined();
    expect(avant.orientation).toBe(6);

    const sorties = await traiterPhoto(source);
    for (const taille of [160, 480, 960] as const) {
      const apres = await sharp(sorties[taille]).metadata();
      expect(apres).toMatchObject({ format: "webp", width: taille, height: taille });
      expect([apres.exif, apres.xmp, apres.iptc, apres.icc, apres.orientation]).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
      expect(sorties[taille].includes("Appareil fictif")).toBe(false);
    }
    const { data, info } = await sharp(sorties[160]).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => data.subarray((y * info.width + x) * info.channels);
    expect(pixel(80, 10)[0]).toBeGreaterThan(200);
    expect(pixel(80, 150)[2]).toBeGreaterThan(200);
  });

  it.each([
    ["GIF", () => image().gif().toBuffer()],
    ["SVG", async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["faux JPEG", async () => Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])],
    ["image-bombe", () => image(8000, 8000).png().toBuffer()],
  ])("refuse : %s", async (_nom, fabriquer) => {
    await seConnecter(await compte());
    const reponse = await POST(envoi(await fabriquer()));
    expect(reponse.status).toBe(400);
    expect(fichiersStockes()).toEqual([]);
    await expect(db.profilComite.count()).resolves.toBe(0);
  }, 30_000);
});

describe("envoi", () => {
  it("refuse sans origine, sans session, pour autrui et au-delà de la taille", async () => {
    const autre = await compte();
    const moi = await compte();
    const contenu = await jpeg();
    await expect(POST(envoi(contenu))).resolves.toMatchObject({ status: 401 });
    await seConnecter(moi);
    await expect(
      POST(envoi(contenu, { entetes: { origin: "https://ailleurs.example.test" } })),
    ).resolves.toMatchObject({ status: 403 });
    await expect(POST(envoi(contenu, { compteId: autre.id }))).resolves.toMatchObject({
      status: 403,
    });
    await expect(POST(envoi(new Uint8Array(TAILLE_MAX_PHOTO + 1)))).resolves.toMatchObject({
      status: 413,
    });
    expect(fichiersStockes()).toEqual([]);
  });

  it("limite le débit par compte", async () => {
    await seConnecter(await compte());
    const invalide = Buffer.from("pas une image");
    for (let i = 0; i < ENVOIS_MAX; i += 1) await POST(envoi(invalide));
    await expect(POST(envoi(invalide))).resolves.toMatchObject({ status: 429 });
  });

  it("remplace la photo et efface les anciens fichiers", async () => {
    const moi = await compte();
    await seConnecter(moi);
    const premiere = await envoyer();
    const anciens = fichiersStockes();
    expect(anciens).toHaveLength(3);
    const seconde = await envoyer();
    expect(seconde).not.toBe(premiere);
    expect(fichiersStockes()).toHaveLength(3);
    expect(fichiersStockes().some((nom) => anciens.includes(nom))).toBe(false);

    await expect(retirerMaPhoto()).resolves.toEqual({ ok: true });
    expect(fichiersStockes()).toEqual([]);
  });

  it("efface les nouveaux fichiers et garde les anciens si l'écriture échoue", async () => {
    await seConnecter(await compte());
    await envoyer();
    const anciens = fichiersStockes();
    const reel = obtenirStockage();
    let ecritures = 0;
    definirStockage({
      ...reel,
      ecrire: async (nom, contenu) => {
        if (++ecritures === 3) throw new Error("disque plein (test)");
        await reel.ecrire(nom, contenu);
      },
    });
    const console_ = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(POST(envoi(await jpeg()))).resolves.toMatchObject({ status: 500 });
    } finally {
      definirStockage(reel);
      console_.mockRestore();
    }
    expect(fichiersStockes()).toEqual(anciens);
  });

  it("laisse un administrateur envoyer la photo d'un autre", async () => {
    const cible = await compte();
    await seConnecter(await administrateur());
    const photoId = await envoyer(cible.id);
    await expect(db.profilComite.findUnique({ where: { photoId } })).resolves.toMatchObject({
      compteId: cible.id,
    });
  });
});

describe("service des photos", () => {
  it("ne sert en public que la photo d'un profil public, avec la même 404 sinon", async () => {
    const moi = await compte();
    await seConnecter(moi);
    await profilEnBase(moi.id, { photoId: null });
    const photoId = await envoyer();
    seDeconnecter();

    const ok = await lire(publique, photoId, "160");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("public, max-age=604800");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await sharp(Buffer.from(await ok.arrayBuffer())).metadata()).toMatchObject({
      width: 160,
    });

    const inconnue = await lire(publique, "0".repeat(32));
    const reference = [inconnue.status, await inconnue.text()];
    const refus = async (taille?: string) => {
      const reponse = await lire(publique, photoId, taille);
      return [reponse.status, await reponse.text()];
    };
    expect(reference[0]).toBe(404);
    expect(await refus("999")).toEqual(reference);
    for (const data of [{ masqueLe: new Date() }, { masqueLe: null, biographie: null }]) {
      await db.profilComite.update({ where: { compteId: moi.id }, data });
      expect(await refus()).toEqual(reference);
    }
    await db.profilComite.update({
      where: { compteId: moi.id },
      data: { biographie: "x".repeat(80) },
    });
    expect((await lire(publique, photoId)).status).toBe(200);
    await db.compteComite.update({ where: { id: moi.id }, data: { actif: false } });
    expect(await refus()).toEqual(reference);
  });

  it("sert à l'annuaire les profils non publics, aux seuls comptes actifs", async () => {
    const moi = await compte();
    await seConnecter(moi);
    const photoId = await envoyer();
    expect((await lire(publique, photoId)).status).toBe(404);

    const lecteur = await compte();
    await seConnecter(lecteur);
    const ok = await lire(annuaire, photoId);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toMatch(/^private/);

    await db.compteComite.update({ where: { id: moi.id }, data: { actif: false } });
    expect((await lire(annuaire, photoId)).status).toBe(404);
    await seConnecter(await administrateur());
    expect((await lire(annuaire, photoId)).status).toBe(200);

    seDeconnecter();
    expect((await lire(annuaire, photoId)).status).toBe(401);
  });
});
