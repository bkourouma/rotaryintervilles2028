import {
  activite,
  administrateur,
  compteRendu,
  depense,
  ligneBudget,
  membre,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderProjet,
} from "./helpers";

import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/projet/pieces-jointes/[id]/route";
import { POST } from "@/app/api/projet/pieces-jointes/route";
import { db } from "@/server/db";
import { annulerDepense, validerDepense } from "@/server/projet/actions/budget";
import { lirePiecesJointes, supprimerPieceJointe } from "@/server/projet/actions/pieces-jointes";
import {
  definirStockage,
  obtenirStockage,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const stockageInitial = obtenirStockage();
let dossier: string;

beforeEach(async () => {
  await viderProjet();
  dossier = mkdtempSync(join(tmpdir(), "daloa-pieces-"));
  vi.stubEnv("STORAGE_DIR", dossier);
});
afterEach(() => {
  definirStockage(stockageInitial);
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});

const PDF = "%PDF-1.7\nContenu fictif.\n%%EOF\n";
const URL_ENVOI = "http://localhost/api/projet/pieces-jointes";

function envoyer(
  parent: string,
  {
    nom = "justificatif-fictif.pdf",
    contenu = PDF,
    origine = "http://localhost",
  }: { nom?: string; contenu?: string | Uint8Array<ArrayBuffer>; origine?: string } = {},
) {
  const formulaire = new FormData();
  formulaire.set("fichier", new File([contenu], nom));
  return POST(
    new Request(`${URL_ENVOI}?${parent}`, {
      method: "POST",
      headers: { origin: origine, host: "localhost" },
      body: formulaire,
    }),
  );
}

const telecharger = (id: string) =>
  GET(new Request(`${URL_ENVOI}/x`), { params: Promise.resolve({ id }) });

async function ajoutee(reponse: Promise<Response>): Promise<string> {
  const r = await reponse;
  const corps = await r.json();
  expect(corps).toMatchObject({ ok: true });
  expect(r.status).toBe(201);
  return corps.id;
}

const fichiers = () => (existsSync(dossier) ? readdirSync(dossier) : []);

async function refusee(reponse: Promise<Response>, statut: number, champ = "_global") {
  const r = await reponse;
  expect(r.status).toBe(statut);
  expect(await r.json()).toMatchObject({ ok: false, erreurs: { [champ]: expect.any(Array) } });
}

async function semerActivite() {
  const resp = await responsable("transport");
  const { id } = await activite({ auteurId: resp.id });
  return { resp, parent: `activiteId=${id}`, activiteId: id };
}

async function semerDepense() {
  const admin = await administrateur();
  const ligne = await ligneBudget({ auteurId: admin.id });
  const { id } = await depense({ ligneId: ligne.id, saisieParId: admin.id });
  return { admin, parent: `depenseId=${id}`, depenseId: id };
}

describe("envoi", () => {
  it("enregistre, journalise et historise sans révéler le nom de stockage", async () => {
    const { resp, parent, activiteId } = await semerActivite();
    await seConnecter(resp);
    const id = await ajoutee(envoyer(parent));

    const piece = await db.pieceJointe.findUniqueOrThrow({ where: { id } });
    expect(piece).toMatchObject({ activiteId, typeMime: "application/pdf", auteurId: resp.id });
    expect(fichiers()).toEqual([piece.nomStockage]);
    expect(await db.journalAudit.count({ where: { action: "PIECE_JOINTE_AJOUTEE" } })).toBe(1);
    expect(await db.historiqueActivite.findFirst()).toMatchObject({
      champ: "piecesJointes",
      apres: "justificatif-fictif.pdf",
    });
    const liste = await lirePiecesJointes({ activiteId });
    expect(liste).toMatchObject({ ok: true, peutJoindre: true, pieces: [{ id }] });
    expect(JSON.stringify(liste)).not.toContain(piece.nomStockage);
  });

  it("refuse une origine étrangère et l'absence de session", async () => {
    const { resp, parent } = await semerActivite();
    await refusee(envoyer(parent), 401);
    await seConnecter(resp);
    await refusee(envoyer(parent, { origine: "https://ailleurs.example" }), 403);
    expect(fichiers()).toEqual([]);
  });

  it("exige exactement un parent", async () => {
    const { resp, parent } = await semerActivite();
    await seConnecter(resp);
    for (const mauvais of ["", `${parent}&depenseId=x`, `${parent}&${parent}`, "autre=1"]) {
      await refusee(envoyer(mauvais), 400);
    }
  });

  it.each([
    ["type refusé", { nom: "page.html", contenu: "<html></html>" }, 415],
    ["signature non conforme", { nom: "faux.pdf", contenu: "pas un PDF" }, 415],
    ["fichier vide", { contenu: "" }, 400],
    ["taille dépassée", { contenu: new Uint8Array(TAILLE_MAX_PIECE_JOINTE + 1) }, 413],
  ])("refuse : %s", async (_cas, envoi, statut) => {
    const { resp, parent } = await semerActivite();
    await seConnecter(resp);
    await refusee(envoyer(parent, envoi), statut, "fichier");
    expect(fichiers()).toEqual([]);
    expect(await db.pieceJointe.count()).toBe(0);
  });

  it("ne garde d'un nom d'origine piégé que son dernier segment", async () => {
    const { resp, parent } = await semerActivite();
    await seConnecter(resp);
    const id = await ajoutee(envoyer(parent, { nom: "../../public/evasion.pdf" }));
    const piece = await db.pieceJointe.findUniqueOrThrow({ where: { id } });
    expect(piece.nomOrigine).toBe("evasion.pdf");
    expect(fichiers()).toEqual([piece.nomStockage]);
  });

  it("efface le fichier si la dépense est validée pendant l'envoi", async () => {
    const { admin, parent, depenseId } = await semerDepense();
    await seConnecter(admin);
    definirStockage({
      ...stockageInitial,
      async ecrire(nom, contenu) {
        await stockageInitial.ecrire(nom, contenu);
        await db.depense.update({ where: { id: depenseId }, data: { valideeParId: admin.id } });
      },
    });
    await refusee(envoyer(parent), 403);
    expect(fichiers()).toEqual([]);
    expect(await db.pieceJointe.count()).toBe(0);
  });
});

describe("droits par parent", () => {
  it("activité : invisible comme inexistante, visible mais non affecté refusé", async () => {
    const { parent } = await semerActivite();
    await seConnecter(await membre("protocole"));
    const invisible = await envoyer(parent);
    const absente = await envoyer("activiteId=inconnue");
    expect([invisible.status, absente.status]).toEqual([404, 404]);
    expect(await invisible.json()).toEqual(await absente.json());

    await seConnecter(await membre("transport"));
    await refusee(envoyer(parent), 403);
    expect(fichiers()).toEqual([]);
  });

  it("compte rendu : brouillon par son responsable, ni par un membre ni après validation", async () => {
    const resp = await responsable("transport");
    const cr = await compteRendu({ auteurId: resp.id, commission: "transport" });
    const parent = `compteRenduId=${cr.id}`;
    await seConnecter(await membre("transport"));
    await refusee(envoyer(parent), 403);
    await seConnecter(await sansCommission());
    await refusee(envoyer(parent), 404);

    await seConnecter(resp);
    const id = await ajoutee(envoyer(parent));
    await db.compteRendu.update({ where: { id: cr.id }, data: { statut: "VALIDE" } });
    await refusee(envoyer(parent), 403);
    await expect(supprimerPieceJointe(id)).resolves.toMatchObject({ ok: false });
  });

  it("dépense : refusé à un simple membre", async () => {
    const { parent } = await semerDepense();
    await seConnecter(await membre("transport"));
    await refusee(envoyer(parent), 403);
    await refusee(envoyer("depenseId=inconnue"), 404);
  });

  it("justificatif : son déposant ne valide plus la dépense, puis rien ne change", async () => {
    const { parent, depenseId } = await semerDepense();
    const deposant = await tresorier();
    await seConnecter(deposant);
    const id = await ajoutee(envoyer(parent));
    expect(await db.depense.findUniqueOrThrow({ where: { id: depenseId } })).toMatchObject({
      modifieeParId: deposant.id,
    });
    await expect(validerDepense(depenseId)).resolves.toMatchObject({ ok: false });

    // Le journal s'en souvient même après une autre modification.
    const second = await tresorier();
    await seConnecter(second);
    await expect(supprimerPieceJointe(id)).resolves.toEqual({ ok: true });
    const autre = await ajoutee(envoyer(parent));
    await seConnecter(deposant);
    await expect(validerDepense(depenseId)).resolves.toMatchObject({ ok: false });

    await seConnecter(await tresorier());
    await expect(validerDepense(depenseId)).resolves.toMatchObject({ ok: true });
    await refusee(envoyer(parent), 403);
    await seConnecter(second);
    await expect(supprimerPieceJointe(autre)).resolves.toMatchObject({ ok: false });
  });

  it.each(["ajout", "retrait"])(
    "%s d'un justificatif : les approbations en cours sont annulées",
    async (geste) => {
      const { admin, parent, depenseId } = await semerDepense();
      await seConnecter(admin);
      const id = await ajoutee(envoyer(parent));
      await db.reglageBudget.create({
        data: { seuilSecondeApprobationFcfa: 1, modifieParId: admin.id },
      });
      const caisse = await tresorier();
      await seConnecter(caisse);
      await expect(validerDepense(depenseId)).resolves.toMatchObject({ validee: false });

      await seConnecter(admin);
      if (geste === "ajout") await ajoutee(envoyer(parent));
      else await expect(supprimerPieceJointe(id)).resolves.toEqual({ ok: true });

      expect(await db.approbationDepense.findMany()).toMatchObject([
        { approbateurId: caisse.id, annuleeParId: admin.id, annuleeLe: expect.any(Date) },
      ]);
    },
  );

  it("retrait d'un justificatif : la dépense est marquée modifiée", async () => {
    const { admin, parent, depenseId } = await semerDepense();
    await seConnecter(admin);
    const id = await ajoutee(envoyer(parent));
    await db.depense.update({ where: { id: depenseId }, data: { modifieeParId: null } });
    await db.journalAudit.deleteMany();
    await expect(supprimerPieceJointe(id)).resolves.toEqual({ ok: true });
    expect(await db.depense.findUniqueOrThrow({ where: { id: depenseId } })).toMatchObject({
      modifieeParId: admin.id,
    });
    expect(
      await db.journalAudit.count({
        where: { action: "DEPENSE_MODIFIEE", cible: depenseId, acteur: admin.id },
      }),
    ).toBe(1);
  });
});

describe("téléchargement et retrait", () => {
  it("sert le fichier en pièce jointe, droits relus à chaque appel", async () => {
    const { resp, parent } = await semerActivite();
    await seConnecter(resp);
    const id = await ajoutee(envoyer(parent));

    const r = await telecharger(id);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(await r.text()).toBe(PDF);

    await db.appartenanceCommission.deleteMany({ where: { compteId: resp.id } });
    expect((await telecharger(id)).status).toBe(404);
    seDeconnecter();
    expect((await telecharger(id)).status).toBe(401);
  });

  it("répond de même pour interdit, inexistant, piégé et retiré ; garde le fichier", async () => {
    const { resp, parent, activiteId } = await semerActivite();
    await seConnecter(resp);
    const id = await ajoutee(envoyer(parent));

    await seConnecter(await membre("protocole"));
    const refus = await Promise.all(
      [id, "inconnue", "../../package.json", "..%2F.env"].map(async (cible) => {
        const r = await telecharger(cible);
        return [r.status, await r.text()];
      }),
    );
    expect(refus[0][0]).toBe(404);
    expect(new Set(refus.map(String)).size).toBe(1);
    await expect(supprimerPieceJointe(id)).resolves.toMatchObject({ ok: false });
    await expect(lirePiecesJointes({ activiteId })).resolves.toMatchObject({ ok: false });

    await seConnecter(resp);
    await expect(supprimerPieceJointe(id)).resolves.toEqual({ ok: true });
    expect((await telecharger(id)).status).toBe(404);
    await expect(lirePiecesJointes({ activiteId })).resolves.toMatchObject({ pieces: [] });
    expect(fichiers()).toHaveLength(1);
    expect(await db.journalAudit.count({ where: { action: "PIECE_JOINTE_SUPPRIMEE" } })).toBe(1);
  });

  it("dépense annulée : envoi refusé, justificatif toujours téléchargeable", async () => {
    const { admin, parent, depenseId } = await semerDepense();
    await seConnecter(admin);
    const id = await ajoutee(envoyer(parent));
    await expect(annulerDepense({ depenseId, motif: "Motif fictif" })).resolves.toMatchObject({
      ok: true,
    });
    await refusee(envoyer(parent), 403);
    await expect(supprimerPieceJointe(id)).resolves.toMatchObject({ ok: false });
    await expect(lirePiecesJointes({ depenseId })).resolves.toMatchObject({
      pieces: [{ id, peutSupprimer: false }],
      peutJoindre: false,
    });
    const r = await telecharger(id);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(PDF);
    expect(fichiers()).toHaveLength(1);
  });

  it("justificatif : réservé même à qui voit la dépense", async () => {
    const { admin, parent, depenseId } = await semerDepense();
    await seConnecter(admin);
    const id = await ajoutee(envoyer(parent));
    await seConnecter(await membre("transport"));
    expect((await telecharger(id)).status).toBe(404);
    await expect(lirePiecesJointes({ depenseId })).resolves.toMatchObject({
      pieces: [],
      peutJoindre: false,
    });
  });

  it("sans session : ni lecture ni retrait", async () => {
    await expect(lirePiecesJointes({ depenseId: "x" })).resolves.toMatchObject({ ok: false });
    await expect(supprimerPieceJointe("x")).resolves.toMatchObject({ ok: false });
  });
});
