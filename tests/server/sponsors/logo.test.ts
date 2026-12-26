import {
  administrateur,
  entreprise,
  habiliteSponsoring,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderSponsors,
} from "./helpers";

import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as routePrivee from "@/app/api/sponsors/entreprises/[id]/logo/route";
import * as routePublique from "@/app/api/sponsors/logo/[id]/route";
import { db } from "@/server/db";
import { definirStockage, obtenirStockage } from "@/server/projet/stockage";
import { changerMasquageSponsor, retirerLogoSponsor } from "@/server/sponsors/actions/affichage";
import { lireAffichagePublic } from "@/server/sponsors/actions/affichage";
import { lireEntreprise } from "@/server/sponsors/actions/entreprises";
import { MESSAGES_LOGO, PIXELS_MAX, traiterLogo } from "@/server/sponsors/image";
import { lireSponsorsPublics } from "@/server/sponsors/public";
import { TAILLE_MAX_LOGO } from "@/server/sponsors/validation/affichage";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const HOTE = "daloa.example.test";
const stockageInitial = obtenirStockage();
let dossier: string;

beforeEach(async () => {
  await viderSponsors();
  dossier = await mkdtemp(join(tmpdir(), "logos-"));
  vi.stubEnv("STORAGE_DIR", dossier);
});
afterEach(async () => {
  definirStockage(stockageInitial);
  vi.unstubAllEnvs();
  await rm(dossier, { recursive: true, force: true });
});

const fichiers = async () => (await readdir(dossier)).sort();

/** Image unie, à moitié transparente par défaut. */
const image = (largeur = 1000, hauteur = 500, alpha = 0.5) =>
  sharp({
    create: {
      width: largeur,
      height: hauteur,
      channels: 4,
      background: { r: 200, g: 30, b: 30, alpha },
    },
  });

const parametres = (id: string) => ({ params: Promise.resolve({ id }) });

function requete(
  id: string,
  contenu: Uint8Array | string,
  { nom = "logo.png", origine = HOTE } = {},
) {
  const corps = new FormData();
  corps.append("fichier", new File([contenu as BlobPart], nom));
  return new Request(`https://${HOTE}/api/sponsors/entreprises/${id}/logo`, {
    method: "POST",
    headers: { host: HOTE, origin: `https://${origine}` },
    body: corps,
  });
}

async function envoyer(id: string, contenu: Uint8Array | string, options = {}) {
  const demande = requete(id, contenu, options);
  const reponse = await routePrivee.POST(demande, parametres(id));
  return { statut: reponse.status, corps: await reponse.json(), corpsLu: demande.bodyUsed };
}

const adresse = (chemin: string) => new Request(`https://${HOTE}${chemin}`);
const lirePublic = (id: string, suite = "") =>
  routePublique.GET(adresse(`/api/sponsors/logo/${id}${suite}`), parametres(id));
const lirePrive = (id: string, suite = "") =>
  routePrivee.GET(adresse(`/api/sponsors/entreprises/${id}/logo${suite}`), parametres(id));

const octets = async (reponse: Response) => Buffer.from(await reponse.arrayBuffer());

/** Habilité connecté et une entreprise fictive, confirmée ou non. */
async function semer(etape: "CONFIRME" | "CONTACTE" = "CONFIRME") {
  const compte = await habiliteSponsoring();
  await seConnecter(compte);
  const { id } = await entreprise({ creeParId: compte.id, etape });
  return { compte, id };
}

const logoDe = (entrepriseId: string) =>
  db.logoSponsor.findUniqueOrThrow({ where: { entrepriseId }, include: { declinaisons: true } });

describe("traitement de l'image", () => {
  const decliner = async (nom: string, contenu: Uint8Array) =>
    (await traiterLogo({ nom, contenu })).declinaisons;

  it("décline en WebP sans agrandir, transparence conservée", async () => {
    const declinaisons = await decliner("logo.png", await image().png().toBuffer());
    expect(declinaisons.map(({ taille, largeur, hauteur }) => [taille, largeur, hauteur])).toEqual([
      ["petite", 240, 120],
      ["moyenne", 480, 240],
      ["grande", 960, 480],
    ]);
    for (const { contenu, largeur } of declinaisons) {
      expect(await sharp(contenu).metadata()).toMatchObject({
        format: "webp",
        width: largeur,
        hasAlpha: true,
      });
      const { data } = await sharp(contenu).raw().toBuffer({ resolveWithObject: true });
      expect(data[3]).toBeGreaterThan(120);
      expect(data[3]).toBeLessThan(135);
    }
  });

  it("ne garde que les tailles utiles d'une petite image", async () => {
    const petite = await decliner("logo.webp", await image(100, 60).webp().toBuffer());
    expect(petite).toMatchObject([{ taille: "petite", largeur: 100, hauteur: 60 }]);
    const moyenne = await decliner("logo.png", await image(60, 300).png().toBuffer());
    expect(moyenne.map(({ taille, hauteur }) => [taille, hauteur])).toEqual([
      ["petite", 240],
      ["moyenne", 300],
    ]);
  });

  it("applique l'orientation EXIF et supprime toutes les métadonnées", async () => {
    // Moitié gauche rouge, moitié droite bleue ; orientation 6 : quart de tour à droite.
    const bleu = await sharp({
      create: { width: 200, height: 200, channels: 3, background: "#0000ff" },
    })
      .png()
      .toBuffer();
    const source = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "#ff0000" },
    })
      .composite([{ input: bleu, left: 200, top: 0 }])
      .withMetadata({ orientation: 6, icc: "srgb", exif: { IFD0: { Copyright: "AUTEUR-SECRET" } } })
      .withXmp("<x:xmpmeta xmlns:x='adobe:ns:meta/'>AUTEUR-SECRET</x:xmpmeta>")
      .jpeg()
      .toBuffer();
    expect(await sharp(source).metadata()).toMatchObject({ orientation: 6 });
    expect(source.includes("AUTEUR-SECRET")).toBe(true);

    for (const { contenu } of await decliner("photo.JPG", source)) {
      const meta = await sharp(contenu).metadata();
      expect(meta.height).toBe(meta.width! * 2);
      for (const champ of ["exif", "icc", "xmp", "iptc", "orientation"] as const) {
        expect(meta[champ]).toBeUndefined();
      }
      expect(contenu.includes("AUTEUR-SECRET")).toBe(false);
      const { data, info } = await sharp(contenu).raw().toBuffer({ resolveWithObject: true });
      const pixel = (y: number) => {
        const debut = (y * info.width + Math.floor(info.width / 2)) * info.channels;
        return [...data.subarray(debut, debut + 3)];
      };
      const [haut, bas] = [pixel(10), pixel(info.height - 10)];
      expect(haut[0]).toBeGreaterThan(200);
      expect(bas[2]).toBeGreaterThan(200);
    }
  });

  it.each([
    ["CMJN", () => image(300, 300, 1).toColourspace("cmyk").jpeg().toBuffer(), "logo.jpg"],
    ["gris 8 bits", () => image(300, 300).toColourspace("b-w").png().toBuffer(), "logo.png"],
    ["16 bits", () => image(300, 300).toColourspace("rgb16").png().toBuffer(), "logo.png"],
    ["gris 16 bits", () => image(300, 300).toColourspace("grey16").png().toBuffer(), "logo.png"],
    ["palette", () => image(300, 300).png({ palette: true }).toBuffer(), "logo.png"],
  ])("garde les couleurs d'une image : %s", async (_, produire, nom) => {
    const source = await produire();
    const moyenne = async (contenu: Buffer) =>
      (await sharp(contenu).toColourspace("srgb").png().toBuffer().then((png) => sharp(png).stats()))
        .channels.map(({ mean }) => mean);
    const [attendue, obtenue] = [
      await moyenne(source),
      await moyenne((await decliner(nom, source))[0].contenu),
    ];
    for (const i of [0, 1, 2]) {
      const reference = attendue[i] !== undefined && attendue.length >= 3 ? attendue[i] : attendue[0];
      expect(Math.abs(obtenue[i] - reference)).toBeLessThan(8);
    }
  });

  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>1</script></svg>';
  it.each([
    ["SVG", "logo.svg", () => SVG, MESSAGES_LOGO.TYPE_REFUSE],
    ["PDF", "logo.pdf", () => "%PDF-1.7\n%%EOF\n", MESSAGES_LOGO.TYPE_REFUSE],
    ["sans extension", "logo", () => image().png().toBuffer(), MESSAGES_LOGO.TYPE_REFUSE],
    ["double extension", "logo.png.svg", () => SVG, MESSAGES_LOGO.TYPE_REFUSE],
    ["SVG nommé .png", "logo.png", () => SVG, MESSAGES_LOGO.CONTENU_REFUSE],
    // Refusé sur sa signature : ouvert par sharp, il dépasserait la limite de pixels.
    [
      "SVG immense nommé .png",
      "logo.png",
      () => '<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="20000"/>',
      MESSAGES_LOGO.CONTENU_REFUSE,
    ],
    ["GIF nommé .png", "logo.png", () => image().gif().toBuffer(), MESSAGES_LOGO.CONTENU_REFUSE],
    ["JPEG nommé .png", "logo.png", () => image().jpeg().toBuffer(), MESSAGES_LOGO.CONTENU_REFUSE],
    [
      "signature PNG suivie d'un SVG",
      "logo.png",
      () => Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), Buffer.from(SVG)]),
      MESSAGES_LOGO.CONTENU_REFUSE,
    ],
    ["fichier vide", "logo.png", () => "", MESSAGES_LOGO.VIDE],
    ["plus de 5 Mo", "logo.png", () => Buffer.alloc(TAILLE_MAX_LOGO + 1), MESSAGES_LOGO.TROP_GROS],
  ])("refuse : %s", async (_, nom, produire, message) => {
    const contenu = Buffer.from(await produire());
    await expect(decliner(nom, contenu)).rejects.toMatchObject({ champ: "fichier", message });
  });

  it.each(["jpeg", "png", "webp"] as const)("refuse une image %s tronquée", async (format) => {
    // Du bruit : une image unie tient dans les premiers octets.
    const entiere = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 3,
        noise: { type: "gaussian", mean: 128, sigma: 50 },
        background: "#000000",
      },
    })
      .toFormat(format)
      .toBuffer();
    await expect(decliner(`logo.${format}`, entiere)).resolves.toHaveLength(2);
    await expect(
      decliner(`logo.${format}`, entiere.subarray(0, entiere.length / 2)),
    ).rejects.toMatchObject({ message: MESSAGES_LOGO.CONTENU_REFUSE });
  });

  it("refuse une bombe de décompression, petite sur le disque", async () => {
    const hauteur = 5000;
    const largeur = PIXELS_MAX / hauteur + 1;
    const bombe = await image(largeur, hauteur, 1).png({ compressionLevel: 9 }).toBuffer();
    expect(bombe.length).toBeLessThan(TAILLE_MAX_LOGO);
    await expect(decliner("logo.png", bombe)).rejects.toMatchObject({
      message: MESSAGES_LOGO.TROP_DE_PIXELS,
    });
  });
});

describe("logo très clair sur fond transparent", () => {
  /** Carré d'une couleur au centre d'un fond, transparent par défaut. */
  async function carre(couleur: string, fond: string | { alpha: number } = { alpha: 0 }) {
    const background = typeof fond === "string" ? fond : { r: 0, g: 0, b: 0, ...fond };
    const motif = await sharp({
      create: { width: 100, height: 100, channels: 4, background: couleur },
    })
      .png()
      .toBuffer();
    return sharp({ create: { width: 200, height: 200, channels: 4, background } })
      .composite([{ input: motif }])
      .png()
      .toBuffer();
  }
  const mesurer = async (contenu: Buffer, nom = "logo.png") =>
    (await traiterLogo({ nom, contenu })).tresClair;

  it.each([
    ["blanc sur transparent", () => carre("#ffffff"), true],
    ["gris très pâle sur transparent", () => carre("#ededed"), true],
    ["fond blanc opaque", () => carre("#ffffff", "#ffffff"), false],
    ["blanc sur fond sombre opaque", () => carre("#ffffff", "#102040"), false],
    ["rouge sur transparent", () => carre("#c81e1e"), false],
    ["jaune vif sur transparent", () => carre("#ffff00"), false],
    ["noir sur transparent", () => carre("#000000"), false],
    ["gris et transparence", () => sharp({ create: { width: 90, height: 90, channels: 4, background: "#ffffff80" } }).toColourspace("b-w").png().toBuffer(), true],
  ])("%s", async (_, produire, attendu) => {
    expect(await mesurer(await produire())).toBe(attendu);
  });

  it("un blanc mêlé d'une part de couleur n'est pas signalé", async () => {
    const trait = await sharp({
      create: { width: 100, height: 10, channels: 4, background: "#102040" },
    })
      .png()
      .toBuffer();
    const melange = await sharp(await carre("#ffffff"))
      .composite([{ input: trait }])
      .png()
      .toBuffer();
    expect(await mesurer(melange)).toBe(false);
  });

  it("est lu sur la fiche, l'affichage et le site, et suit le remplacement", async () => {
    const { id } = await semer();
    const lus = async () => {
      const fiche = await lireEntreprise(id);
      const affichage = await lireAffichagePublic();
      if (!fiche.ok || !affichage.ok) throw new Error("lectures attendues");
      return [
        fiche.entreprise.logoTresClair,
        affichage.groupes[0].sponsors[0].logoTresClair,
        (await lireSponsorsPublics())[0].sponsors[0].logoTresClair,
      ];
    };

    expect((await envoyer(id, await carre("#ffffff"))).statut).toBe(201);
    expect(await lus()).toEqual([true, true, true]);
    await envoyer(id, await carre("#c81e1e"));
    expect(await lus()).toEqual([false, false, false]);

    // Logo ancien, jamais mesuré : le champ est absent.
    await db.logoSponsor.update({ where: { entrepriseId: id }, data: { tresClair: null } });
    expect((await lireSponsorsPublics())[0].sponsors[0]).not.toHaveProperty("logoTresClair");
    expect(await lus()).toEqual([undefined, undefined, undefined]);
  });
});

describe("envoi", () => {
  it("enregistre des WebP au nom aléatoire, jamais le fichier d'origine, et journalise", async () => {
    const { compte, id } = await semer("CONTACTE");
    const source = await image().png().toBuffer();
    const { statut, corps } = await envoyer(id, source);

    expect(statut).toBe(201);
    const logo = await logoDe(id);
    expect(logo.id).toMatch(/^[0-9a-f]{32}$/);
    expect(corps).toEqual({
      ok: true,
      logo: {
        src: `/api/sponsors/entreprises/${id}/logo?taille=grande&v=${logo.id}`,
        srcSet: ["petite 240", "moyenne 480", "grande 960"]
          .map((d) => d.split(" "))
          .map(([t, l]) => `/api/sponsors/entreprises/${id}/logo?taille=${t}&v=${logo.id} ${l}w`)
          .join(", "),
        largeur: 960,
        hauteur: 480,
      },
    });
    expect(await fichiers()).toEqual(logo.declinaisons.map((d) => d.nomStockage).sort());
    for (const { nomStockage, tailleOctets } of logo.declinaisons) {
      const contenu = await readFile(join(dossier, nomStockage));
      expect(contenu).toHaveLength(tailleOctets);
      expect((await sharp(contenu).metadata()).format).toBe("webp");
    }
    expect(await db.journalAudit.findMany({ where: { cible: id } })).toMatchObject([
      { acteur: compte.id, action: "SPONSOR_LOGO_AJOUTE", details: null },
    ]);
  });

  it("vérifie origine, session, habilitation et entreprise avant de lire le corps", async () => {
    const { compte, id } = await semer();
    const contenu = await image().png().toBuffer();
    const refus = async (cible: string, statut: number, options = {}) =>
      expect(await envoyer(cible, contenu, options)).toMatchObject({ statut, corpsLu: false });

    await refus(id, 403, { origine: "ailleurs.example.test" });
    await refus("inexistante", 404);
    for (const autre of [await sansCommission(), await tresorier()]) {
      await seConnecter(autre);
      await refus(id, 403);
      await refus("inexistante", 403);
    }
    await seConnecter(compte);
    await db.compteComite.update({ where: { id: compte.id }, data: { actif: false } });
    await refus(id, 401);
    seDeconnecter();
    await refus(id, 401);

    expect(await fichiers()).toEqual([]);
    expect(await db.logoSponsor.count()).toBe(0);
    expect(await db.journalAudit.count({ where: { cible: id } })).toBe(0);
  });

  it.each([
    ["type refusé", "<svg/>", { nom: "logo.svg" }, 415],
    ["contenu trompeur", "<svg/>", {}, 415],
    ["fichier vide", "", {}, 400],
    ["plus de 5 Mo", new Uint8Array(TAILLE_MAX_LOGO + 1), {}, 413],
  ])("refuse sans rien écrire : %s", async (_, contenu, options, attendu) => {
    const { id } = await semer();
    const { statut, corps } = await envoyer(id, contenu, options);
    expect(statut).toBe(attendu);
    expect(corps.ok).toBe(false);
    expect(corps.erreurs.fichier).toHaveLength(1);
    expect(await fichiers()).toEqual([]);
    expect(await db.logoSponsor.count()).toBe(0);
  });

  it("remplace : nouvelle adresse, l'ancienne ne répond plus, anciens fichiers effacés", async () => {
    const { id } = await semer();
    await envoyer(id, await image().png().toBuffer());
    const ancien = await logoDe(id);
    const servie = await lirePublic(ancien.id);
    expect(servie.status).toBe(200);
    // Lue jusqu'au bout, pour que le fichier soit refermé.
    await octets(servie);
    await envoyer(id, await image(100, 100).png().toBuffer());

    const nouveau = await logoDe(id);
    expect(nouveau.id).not.toBe(ancien.id);
    expect((await lirePublic(ancien.id)).status).toBe(404);
    expect(await db.logoSponsor.count()).toBe(1);
    expect(await db.declinaisonLogo.count()).toBe(1);
    const restants = await fichiers();
    expect(restants).toContain(nouveau.declinaisons[0].nomStockage);
    expect(restants).toHaveLength(1);
  });

  describe("sans fichier orphelin, l'ancien logo restant en place", () => {
    async function avecAncienLogo() {
      const { compte, id } = await semer();
      await envoyer(id, await image(100, 100).png().toBuffer());
      return { compte, id, avant: await logoDe(id), surDisque: await fichiers() };
    }
    async function verifier(
      { id, avant, surDisque }: Awaited<ReturnType<typeof avecAncienLogo>>,
      statut: number,
    ) {
      vi.spyOn(console, "error").mockImplementationOnce(() => {});
      expect((await envoyer(id, await image().png().toBuffer())).statut).toBe(statut);
      expect(await fichiers()).toEqual(surDisque);
      expect(await logoDe(id)).toEqual(avant);
      expect(await db.journalAudit.count({ where: { action: "SPONSOR_LOGO_REMPLACE" } })).toBe(0);
    }

    it("si la base échoue", async () => {
      const etat = await avecAncienLogo();
      await db.$executeRawUnsafe(
        `CREATE TRIGGER panne BEFORE INSERT ON "DeclinaisonLogo" BEGIN SELECT RAISE(ABORT, 'panne'); END`,
      );
      try {
        await verifier(etat, 500);
      } finally {
        await db.$executeRawUnsafe("DROP TRIGGER panne");
      }
    });

    it("si l'écriture d'une déclinaison échoue", async () => {
      const etat = await avecAncienLogo();
      let ecritures = 0;
      definirStockage({
        ...stockageInitial,
        ecrire: async (nom, contenu) => {
          if (++ecritures === 3) throw new Error("disque plein");
          await stockageInitial.ecrire(nom, contenu);
        },
      });
      await verifier(etat, 500);
      expect(ecritures).toBe(3);
    });

    it("si l'habilitation est retirée pendant l'envoi", async () => {
      const etat = await avecAncienLogo();
      definirStockage({
        ...stockageInitial,
        ecrire: async (nom, contenu) => {
          await stockageInitial.ecrire(nom, contenu);
          await db.compteComite.update({
            where: { id: etat.compte.id },
            data: { sponsoring: false },
          });
        },
      });
      await verifier(etat, 403);
    });
  });
});

describe("retrait du logo", () => {
  it("efface l'enregistrement et les fichiers, et journalise", async () => {
    const { compte, id } = await semer();
    await envoyer(id, await image().png().toBuffer());
    const { id: logoId } = await logoDe(id);

    await expect(retirerLogoSponsor(id)).resolves.toEqual({ ok: true });
    expect(await db.logoSponsor.count()).toBe(0);
    expect(await fichiers()).toEqual([]);
    expect((await lirePublic(logoId)).status).toBe(404);
    expect(
      await db.journalAudit.findFirst({ where: { action: "SPONSOR_LOGO_RETIRE" } }),
    ).toMatchObject({ acteur: compte.id, cible: id });

    await expect(retirerLogoSponsor(id)).resolves.toMatchObject({ ok: false });
    await expect(retirerLogoSponsor("inexistante")).resolves.toMatchObject({ ok: false });
  });

  it("est refusé à un compte non habilité", async () => {
    const { id } = await semer();
    await envoyer(id, await image().png().toBuffer());
    await seConnecter(await sansCommission());
    await expect(retirerLogoSponsor(id)).resolves.toMatchObject({ ok: false });
    expect(await fichiers()).toHaveLength(3);
  });
});

describe("route publique", () => {
  it("sert le logo d'un sponsor public, sans session, avec un cache de 7 jours", async () => {
    const { id } = await semer();
    await envoyer(id, await image().png().toBuffer());
    const logo = await logoDe(id);
    seDeconnecter();

    const reponse = await lirePublic(logo.id);
    expect(reponse.status).toBe(200);
    expect(Object.fromEntries(reponse.headers)).toMatchObject({
      "content-type": "image/webp",
      "cache-control": "public, max-age=604800",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
    expect(await sharp(await octets(reponse)).metadata()).toMatchObject({ width: 960 });
    const petite = await lirePublic(logo.id, "?taille=petite");
    expect(await sharp(await octets(petite)).metadata()).toMatchObject({ width: 240 });
  });

  it("répond le même 404 dans tous les autres cas, même à un administrateur", async () => {
    const { compte, id } = await semer();
    await envoyer(id, await image().png().toBuffer());
    const logo = await logoDe(id);
    const reference = await lirePublic("0".repeat(32));
    const [corps, enTetes] = [await reference.text(), [...reference.headers]];
    expect(reference.status).toBe(404);
    expect(reference.headers.get("cache-control")).toBe("no-store");

    async function verifier404(cible = logo.id, suite = "") {
      const reponse = await lirePublic(cible, suite);
      expect(reponse.status).toBe(404);
      expect([...reponse.headers]).toEqual(enTetes);
      expect(await reponse.text()).toBe(corps);
    }
    // Identifiant de l'entreprise, nom de stockage, chemin, taille inconnue.
    await verifier404(id);
    await verifier404(logo.declinaisons[0].nomStockage);
    await verifier404("../../../.env");
    await verifier404(logo.id, "?taille=inconnue");

    await seConnecter(await administrateur());
    for (const etape of [
      "IDENTIFIE",
      "CONTACTE",
      "PROPOSITION_ENVOYEE",
      "EN_NEGOCIATION",
      "REFUSE",
      "SANS_SUITE",
    ] as const) {
      await db.entreprise.update({ where: { id }, data: { etape } });
      await verifier404();
    }
    await db.entreprise.update({ where: { id }, data: { etape: "CONFIRME" } });
    await seConnecter(compte);
    await changerMasquageSponsor({ entrepriseId: id, masquee: true });
    await verifier404();
    await changerMasquageSponsor({ entrepriseId: id, masquee: false });
    await octets(await lirePublic(logo.id));

    // Fichier absent du disque.
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await rm(join(dossier, logo.declinaisons.find((d) => d.taille === "grande")!.nomStockage));
    await verifier404();
  });
});

describe("route des habilités", () => {
  it("sert un logo à toute étape, sans cache, aux seuls habilités et administrateurs", async () => {
    const { compte, id } = await semer("CONTACTE");
    expect((await lirePrive(id)).status).toBe(404);
    await envoyer(id, await image().png().toBuffer());

    for (const autorise of [compte, await administrateur()]) {
      await seConnecter(autorise);
      const reponse = await lirePrive(id, "?taille=moyenne");
      expect(reponse.status).toBe(200);
      expect(reponse.headers.get("cache-control")).toBe("private, no-store");
      expect(await sharp(await octets(reponse)).metadata()).toMatchObject({ width: 480 });
    }
    for (const refuse of [await sansCommission(), await tresorier()]) {
      await seConnecter(refuse);
      expect((await lirePrive(id)).status).toBe(403);
      // Même réponse pour une entreprise absente : rien ne se devine.
      expect((await lirePrive("inexistante")).status).toBe(403);
    }
    seDeconnecter();
    expect((await lirePrive(id)).status).toBe(401);
  });
});

it.each([
  ["publique", routePublique],
  ["des habilités", routePrivee],
])("HEAD répond 405 sans ouvrir de fichier : route %s", (_, route) => {
  const lire = vi.fn(async () => null);
  definirStockage({ ...stockageInitial, lire });
  const reponse = route.HEAD();
  expect(reponse.status).toBe(405);
  expect(reponse.body).toBeNull();
  expect(lire).not.toHaveBeenCalled();
});
