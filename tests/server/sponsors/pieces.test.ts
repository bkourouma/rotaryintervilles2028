// Justificatifs des versements et preuves des contreparties : envoi, téléchargement,
// retrait, accès et séparation avec la validation.
import {
  administrateur,
  contrepartie,
  engagement,
  entreprise,
  habiliteSponsoring,
  membre,
  responsable,
  seConnecter,
  seDeconnecter,
  tresorier,
  versement,
  versementRecu,
  viderSponsors,
} from "./helpers";

import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/sponsors/pieces/route";
import { GET, HEAD } from "@/app/api/sponsors/pieces/[id]/route";
import { db } from "@/server/db";
import {
  definirStockage,
  MESSAGES_FICHIER,
  obtenirStockage,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage";
import { listerContreparties } from "@/server/sponsors/actions/contreparties";
import * as versements from "@/server/sponsors/actions/engagements";
import { retirerPieceSponsor } from "@/server/sponsors/actions/pieces";
import { MESSAGES_VERSEMENT } from "@/server/sponsors/engagements";
import { ajouterPiece, PIECE_INTROUVABLE } from "@/server/sponsors/pieces";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const stockageInitial = obtenirStockage();
let dossier: string;

beforeEach(async () => {
  await viderSponsors();
  dossier = mkdtempSync(join(tmpdir(), "daloa-pieces-sponsors-"));
  vi.stubEnv("STORAGE_DIR", dossier);
});
afterEach(() => {
  definirStockage(stockageInitial);
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});

const PDF = "%PDF-1.7\nContenu fictif.\n%%EOF\n";
const URL_PIECES = "http://localhost/api/sponsors/pieces";
const fichiers = () => readdirSync(dossier);

function envoyer(
  parent: string,
  {
    nom = "Recu Societe Fictive.pdf",
    contenu = PDF,
    origine = "http://localhost",
  }: { nom?: string; contenu?: string | Uint8Array<ArrayBuffer>; origine?: string } = {},
) {
  const formulaire = new FormData();
  formulaire.set("fichier", new File([contenu], nom));
  return POST(
    new Request(`${URL_PIECES}?${parent}`, {
      method: "POST",
      headers: { origin: origine, host: "localhost" },
      body: formulaire,
    }),
  );
}

const telecharger = (id: string) =>
  GET(new Request(`${URL_PIECES}/x`), { params: Promise.resolve({ id }) });

async function ajoutee(reponse: Promise<Response>): Promise<string> {
  const r = await reponse;
  const corps = await r.json();
  expect(corps).toMatchObject({ ok: true });
  expect(r.status).toBe(201);
  return corps.id;
}

async function refusee(reponse: Promise<Response>, statut: number, champ = "_global") {
  const r = await reponse;
  expect(r.status).toBe(statut);
  expect(r.headers.get("content-disposition")).toBeNull();
  expect(await r.json()).toMatchObject({ ok: false, erreurs: { [champ]: expect.any(Array) } });
}

/** Une réception saisie par `saisisseur`, sans justificatif, et une contrepartie. */
async function preparer() {
  const saisisseur = await habiliteSponsoring();
  const second = await habiliteSponsoring({ nom: "Second Habilité Fictif" });
  const societe = await entreprise({ creeParId: saisisseur.id, etape: "CONFIRME" });
  await engagement({ entrepriseId: societe.id });
  const recu = await versementRecu({ entrepriseId: societe.id, recuSaisiParId: saisisseur.id });
  const due = await contrepartie({ entrepriseId: societe.id });
  return {
    saisisseur,
    second,
    societe,
    versementId: recu.id,
    contrepartieId: due.id,
    surVersement: `versementId=${recu.id}`,
    surContrepartie: `contrepartieId=${due.id}`,
  };
}

async function premierVersement(entrepriseId: string) {
  const suivi = await versements.lireEngagementSponsor(entrepriseId);
  if (!suivi.ok) throw new Error(JSON.stringify(suivi.erreurs));
  return suivi.versements[0];
}

describe("accès", () => {
  it("un habilité dépose, un administrateur télécharge et valide", async () => {
    const { saisisseur, societe, versementId, surVersement } = await preparer();
    await seConnecter(saisisseur);
    const id = await ajoutee(envoyer(surVersement));
    const { nomStockage, ...piece } = await db.pieceSponsor.findUniqueOrThrow({ where: { id } });
    expect(piece).toMatchObject({ versementId, contrepartieId: null, auteurId: saisisseur.id });
    expect(fichiers()).toEqual([nomStockage]);
    const lu = await premierVersement(societe.id);
    expect(lu).toMatchObject({
      justificatifs: [{ id, nomOrigine: "Recu Societe Fictive.pdf", retirable: true }],
      permissions: { modifiable: true, supprimable: false, validable: false },
    });
    expect(JSON.stringify(lu)).not.toContain(nomStockage);

    await seConnecter(await administrateur());
    const reponse = await telecharger(id);
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toBe(PDF);
    expect(reponse.headers.get("content-disposition")).toMatch(/^attachment; /);
    expect(reponse.headers.get("cache-control")).toBe("private, no-store");
    expect((await premierVersement(societe.id)).permissions.validable).toBe(true);
    await expect(versements.validerVersement(versementId)).resolves.toMatchObject({ ok: true });
  });

  it("refuse liste, téléchargement, dépôt et retrait à tout autre compte", async () => {
    const { saisisseur, societe, surVersement, surContrepartie } = await preparer();
    await seConnecter(saisisseur);
    const ids = [await ajoutee(envoyer(surVersement)), await ajoutee(envoyer(surContrepartie))];
    const avant = [await db.pieceSponsor.findMany(), await db.journalAudit.findMany()];

    const comptes = [
      { compte: null, statut: 401 },
      { compte: await responsable("sponsoring-partenariats"), statut: 403 },
      { compte: await membre("sponsoring-partenariats"), statut: 403 },
      { compte: await tresorier(), statut: 403 },
    ];
    for (const { compte, statut } of comptes) {
      if (compte) await seConnecter(compte);
      else seDeconnecter();
      for (const liste of [
        await versements.lireEngagementSponsor(societe.id),
        await listerContreparties(societe.id),
      ]) {
        expect(Object.keys(liste).sort()).toEqual(["erreurs", "ok"]);
      }
      // Même refus pour une pièce qui n'existe pas : rien ne révèle les autres.
      for (const id of [...ids, "inconnue"]) {
        await refusee(telecharger(id), statut);
        await expect(retirerPieceSponsor(id)).resolves.toMatchObject({ ok: false });
      }
      for (const parent of [surVersement, surContrepartie, "versementId=inconnu"]) {
        await refusee(envoyer(parent), statut);
      }
    }
    expect([await db.pieceSponsor.findMany(), await db.journalAudit.findMany()]).toEqual(avant);
    expect(fichiers()).toHaveLength(2);
  });

  it("contrôle l'origine, la session et le droit avant de lire le corps", async () => {
    const { surVersement } = await preparer();
    const essayer = async (origine: string) => {
      const corps = new ReadableStream({ pull: () => Promise.reject(new Error("corps lu")) });
      const request = new Request(`${URL_PIECES}?${surVersement}`, {
        method: "POST",
        headers: {
          origin: origine,
          host: "localhost",
          "content-type": "multipart/form-data; boundary=x",
        },
        body: corps,
        duplex: "half",
      } as RequestInit);
      const reponse = await POST(request);
      expect(request.bodyUsed).toBe(false);
      return reponse.status;
    };
    expect(await essayer("http://localhost")).toBe(401);
    await seConnecter(await tresorier());
    expect(await essayer("http://localhost")).toBe(403);
    await seConnecter(await habiliteSponsoring());
    expect(await essayer("https://ailleurs.example")).toBe(403);
  });

  it("ne donne plus rien à un compte qui perd son habilitation", async () => {
    const { saisisseur, surVersement, versementId } = await preparer();
    await seConnecter(saisisseur);
    const id = await ajoutee(envoyer(surVersement));
    await db.compteComite.update({ where: { id: saisisseur.id }, data: { sponsoring: false } });
    await refusee(telecharger(id), 403);
    // Droits relus dans la transaction : le fichier déjà écrit est effacé.
    await expect(
      ajouterPiece(
        saisisseur.id,
        { type: "versement", id: versementId },
        { nom: "fictif.pdf", contenu: Buffer.from(PDF) },
      ),
    ).rejects.toThrow();
    expect(fichiers()).toHaveLength(1);
  });

  it("répond 405 à HEAD sans lire le fichier", async () => {
    const { saisisseur, surVersement } = await preparer();
    await seConnecter(saisisseur);
    await ajoutee(envoyer(surVersement));
    const lire = vi.fn(async () => null);
    definirStockage({ ...stockageInitial, lire });
    const reponse = HEAD();
    expect(reponse.status).toBe(405);
    expect(reponse.headers.get("allow")).toBe("GET");
    expect(reponse.body).toBeNull();
    expect(lire).not.toHaveBeenCalled();
  });
});

describe("envoi", () => {
  it("exige exactement un parent existant", async () => {
    const { saisisseur, surVersement, surContrepartie } = await preparer();
    await seConnecter(saisisseur);
    for (const mauvais of [
      "",
      "autre=1",
      `${surVersement}&${surContrepartie}`,
      `${surVersement}&${surVersement}`,
    ]) {
      await refusee(envoyer(mauvais), 400);
    }
    await refusee(envoyer("versementId=inconnu"), 404);
    await refusee(envoyer("contrepartieId=inconnu"), 404);
    expect(fichiers()).toEqual([]);
  });

  it("refuse un type falsifié, un format non admis, un fichier vide ou trop gros", async () => {
    const { saisisseur, surVersement } = await preparer();
    await seConnecter(saisisseur);
    const reponse = await envoyer(surVersement, { nom: "faux.pdf", contenu: "MZ programme" });
    expect(reponse.status).toBe(415);
    expect(await reponse.json()).toEqual({
      ok: false,
      erreurs: { fichier: [MESSAGES_FICHIER.CONTENU_REFUSE] },
    });
    await refusee(envoyer(surVersement, { nom: "page.html" }), 415, "fichier");
    await refusee(envoyer(surVersement, { contenu: "" }), 400, "fichier");
    await refusee(
      envoyer(surVersement, { contenu: new Uint8Array(TAILLE_MAX_PIECE_JOINTE + 1) }),
      413,
      "fichier",
    );
    expect(fichiers()).toEqual([]);
    expect(await db.pieceSponsor.count()).toBe(0);
  });

  it("assainit le nom affiché", async () => {
    const { saisisseur, surContrepartie } = await preparer();
    await seConnecter(saisisseur);
    const id = await ajoutee(envoyer(surContrepartie, { nom: "../../nul.pdf" }));
    expect((await db.pieceSponsor.findUniqueOrThrow({ where: { id } })).nomOrigine).toBe(
      "_nul.pdf",
    );
  });
});

describe("validation d'un versement", () => {
  it("est fermée à qui a ajouté ou retiré un justificatif, même après d'autres", async () => {
    const { saisisseur, second, societe, versementId, surVersement } = await preparer();
    const [ajoute, retire] = [await administrateur(), second];
    await seConnecter(ajoute);
    const aRetirer = await ajoutee(envoyer(surVersement));
    await seConnecter(retire);
    await expect(retirerPieceSponsor(aRetirer)).resolves.toEqual({ ok: true });
    // Le saisisseur redevient le dernier modificateur.
    await seConnecter(saisisseur);
    await ajoutee(envoyer(surVersement));

    for (const compte of [saisisseur, ajoute, retire]) {
      await seConnecter(compte);
      expect((await premierVersement(societe.id)).permissions.validable).toBe(false);
      await expect(versements.validerVersement(versementId)).resolves.toEqual({
        ok: false,
        erreurs: { _global: [MESSAGES_VERSEMENT.AUTEUR] },
      });
    }
    await seConnecter(await habiliteSponsoring({ nom: "Troisième Habilité Fictif" }));
    expect((await premierVersement(societe.id)).permissions.validable).toBe(true);
    await expect(versements.validerVersement(versementId)).resolves.toMatchObject({ ok: true });
  });

  it("reste fermée à qui a déposé la pièce avant la saisie de la réception", async () => {
    const { saisisseur, second, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id, datePrevue: "2027-01-01" });
    await seConnecter(second);
    await ajoutee(envoyer(`versementId=${id}`));
    await seConnecter(saisisseur);
    await expect(
      versements.saisirReceptionVersement({
        id,
        montantRecuFcfa: 100,
        dateReception: "2026-01-10",
        moyen: "CHEQUE",
      }),
    ).resolves.toMatchObject({ ok: true });
    await seConnecter(second);
    await expect(versements.validerVersement(id)).resolves.toMatchObject({ ok: false });
    await seConnecter(await administrateur());
    await expect(versements.validerVersement(id)).resolves.toMatchObject({ ok: true });
  });

  it("fige les justificatifs, qui restent téléchargeables, même après annulation", async () => {
    const { saisisseur, second, versementId, surVersement } = await preparer();
    await seConnecter(saisisseur);
    const id = await ajoutee(envoyer(surVersement));

    for (const [data, message] of [
      [{ valideParId: second.id }, MESSAGES_VERSEMENT.VALIDE],
      [{ annuleLe: new Date() }, MESSAGES_VERSEMENT.ANNULE],
    ] as const) {
      await db.versementSponsor.update({ where: { id: versementId }, data });
      const reponse = await envoyer(surVersement);
      expect(reponse.status).toBe(403);
      const refus = { ok: false, erreurs: { _global: [message] } };
      expect(await reponse.json()).toEqual(refus);
      await expect(retirerPieceSponsor(id)).resolves.toEqual(refus);
      const telechargement = await telecharger(id);
      expect(telechargement.status).toBe(200);
      await telechargement.arrayBuffer();
    }
    expect(fichiers()).toHaveLength(1);
  });
});

describe("retrait", () => {
  it("masque la pièce, garde sa ligne et son fichier, et ne se fait qu'une fois", async () => {
    const { saisisseur, second, societe, surContrepartie } = await preparer();
    await seConnecter(saisisseur);
    const id = await ajoutee(envoyer(surContrepartie));
    await seConnecter(second);
    await expect(retirerPieceSponsor(id)).resolves.toEqual({ ok: true });
    expect(await db.pieceSponsor.findUniqueOrThrow({ where: { id } })).toMatchObject({
      retireeLe: expect.any(Date),
      retireeParId: second.id,
    });
    expect(fichiers()).toHaveLength(1);
    await refusee(telecharger(id), 404);
    await expect(listerContreparties(societe.id)).resolves.toMatchObject({
      contreparties: [{ preuves: [], permissions: { supprimable: false } }],
    });
    await expect(retirerPieceSponsor(id)).resolves.toEqual({
      ok: false,
      erreurs: { pieceId: [PIECE_INTROUVABLE] },
    });
  });

  it("journalise chaque geste sans nom ni montant", async () => {
    const { saisisseur, versementId, contrepartieId, surVersement, surContrepartie } =
      await preparer();
    await seConnecter(saisisseur);
    const attendu = [];
    for (const [parent, cible, ajout, retrait] of [
      [
        surVersement,
        versementId,
        "VERSEMENT_JUSTIFICATIF_AJOUTE",
        "VERSEMENT_JUSTIFICATIF_RETIRE",
      ],
      [surContrepartie, contrepartieId, "SPONSOR_PREUVE_AJOUTEE", "SPONSOR_PREUVE_RETIREE"],
    ]) {
      const id = await ajoutee(envoyer(parent));
      await retirerPieceSponsor(id);
      for (const action of [ajout, retrait]) {
        attendu.push({ acteur: saisisseur.id, action, cible, details: `pièce\u00A0: ${id}` });
      }
    }
    const traces = await db.journalAudit.findMany({
      select: { acteur: true, action: true, cible: true, details: true },
      orderBy: { createdAt: "asc" },
    });
    expect(traces).toHaveLength(4);
    expect(traces).toEqual(expect.arrayContaining(attendu));
  });
});
