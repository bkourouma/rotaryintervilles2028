import {
  administrateur,
  compte,
  depense,
  ligneBudget,
  membre,
  pieceJointe,
  profilDe,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/projet/export/budget/route";
import { db } from "@/server/db";
import * as actions from "@/server/projet/actions/budget";
import * as service from "@/server/projet/budget/depenses";
import * as exportBudget from "@/server/projet/budget/export";
import { supprimerPieceJointe } from "@/server/projet/actions/pieces-jointes";
import { verifierAjout } from "@/server/projet/pieces-jointes";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const exporter = (requete = "") =>
  GET(new Request(`http://localhost/api/projet/export/budget${requete}`));

/** Une ligne « transport » à 1000, saisie par l'administrateur. */
async function semer() {
  const admin = await administrateur();
  const ligne = await ligneBudget({ auteurId: admin.id, libelle: "Ligne A" });
  return { admin, ligne };
}

const saisie = (ligneId: string, surcharges: Record<string, unknown> = {}) => ({
  ligneId,
  libelle: "Dépense fictive",
  montantFcfa: 100,
  date: "2027-03-15",
  ...surcharges,
});

async function creee(resultat: Promise<{ ok: boolean }>): Promise<string> {
  const r = await resultat;
  expect(r).toMatchObject({ ok: true });
  return (r as unknown as { id: string }).id;
}

describe("synthèses", () => {
  it("calcule prévu, engagé, payé, reste et attente par ligne, commission et au global", async () => {
    const { admin, ligne } = await semer();
    const autre = await ligneBudget({ auteurId: admin.id, commission: "protocole", montantPrevuFcfa: 500 });
    const vide = await ligneBudget({ auteurId: admin.id, libelle: "Ligne B", montantPrevuFcfa: 200 });
    const base = { ligneId: ligne.id, saisieParId: admin.id };
    await depense({ ...base, montantFcfa: 300 });
    await depense({ ...base, montantFcfa: 400, valideeParId: admin.id });
    await depense({ ...base, montantFcfa: 500, valideeParId: admin.id, statut: "PAYEE" });
    await depense({ ligneId: autre.id, saisieParId: admin.id, montantFcfa: 100 });
    await seConnecter(await membre("scientifique"));

    const r = await actions.syntheseBudget();
    expect(r).toMatchObject({
      ok: true,
      global: {
        prevuFcfa: 1700,
        engageFcfa: 1300,
        payeFcfa: 500,
        resteFcfa: 400,
        enAttenteValidationFcfa: 400,
        annuleFcfa: 0,
      },
    });
    const transport = await actions.budgetCommission("transport");
    expect(transport).toMatchObject({
      ok: true,
      prevuFcfa: 1200,
      engageFcfa: 1200,
      payeFcfa: 500,
      resteFcfa: 0,
      enAttenteValidationFcfa: 300,
      lignes: [
        { id: ligne.id, prevuFcfa: 1000, engageFcfa: 1200, resteFcfa: -200 },
        { id: vide.id, prevuFcfa: 200, engageFcfa: 0, resteFcfa: 200 },
      ],
      droits: { gererLignes: false, saisirDepense: false },
    });
  });

  it("liste et détaille les dépenses pour tout compte actif, avec les filtres", async () => {
    const { admin, ligne } = await semer();
    const attente = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    await depense({ ligneId: ligne.id, saisieParId: admin.id, valideeParId: admin.id });
    await seConnecter(await compte());
    await expect(actions.listerDepenses()).resolves.toMatchObject({ ok: true, total: 2 });
    await expect(actions.listerDepenses({ enAttente: true })).resolves.toMatchObject({
      total: 1,
      elements: [{ id: attente.id, droits: { modifier: false, valider: false } }],
    });
    await expect(actions.listerDepenses({ commission: "protocole" })).resolves.toMatchObject({ total: 0 });
    await expect(actions.detailDepense(attente.id)).resolves.toMatchObject({
      ok: true,
      montantFcfa: 100,
      commission: "transport",
    });
    await expect(actions.detailDepense("inconnue")).resolves.toMatchObject({
      ok: false,
      erreurs: { _global: ["Dépense introuvable."] },
    });
  });

  it("ne renvoie aucun montant sans session ni à un compte désactivé", async () => {
    const { admin, ligne } = await semer();
    const { id } = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    const inactif = await administrateur({ actif: false });
    for (const connecter of [async () => seDeconnecter(), () => seConnecter(inactif)]) {
      await connecter();
      const resultats = await Promise.all([
        actions.syntheseBudget(),
        actions.budgetCommission("transport"),
        actions.listerDepenses(),
        actions.detailDepense(id),
      ]);
      for (const r of resultats) {
        expect(r.ok).toBe(false);
        expect(Object.keys(r)).toEqual(["ok", "erreurs"]);
      }
      const reponse = await exporter();
      expect(reponse.status).toBe(401);
      expect(await reponse.text()).not.toContain("Ligne A");
    }
  });
});

describe("lignes prévisionnelles", () => {
  it("se créent, se modifient et se suppriment, sans doublon de libellé", async () => {
    await seConnecter(await tresorier());
    const entree = { commission: "transport", libelle: "Poste fictif", montantPrevuFcfa: "1 000" };
    const id = await creee(actions.creerLigneBudget(entree));
    await expect(actions.creerLigneBudget({ ...entree, libelle: "POSTE FICTIF" })).resolves.toMatchObject({
      ok: false,
      erreurs: { libelle: [expect.any(String)] },
    });
    await creee(actions.modifierLigneBudget({ ligneId: id, montantPrevuFcfa: 2000 }));
    expect(await db.ligneBudget.findUniqueOrThrow({ where: { id } })).toMatchObject({
      libelle: "Poste fictif",
      montantPrevuFcfa: 2000,
    });
    await creee(actions.supprimerLigneBudget(id));
    expect(await db.ligneBudget.count()).toBe(0);
    for (const trace of await db.journalAudit.findMany()) {
      expect(trace.details).not.toMatch(/1000|2000|Poste/);
    }
  });

  it("refuse de supprimer une ligne qui a des dépenses", async () => {
    const { admin, ligne } = await semer();
    await depense({ ligneId: ligne.id, saisieParId: admin.id });
    await seConnecter(admin);
    await expect(actions.supprimerLigneBudget(ligne.id)).resolves.toMatchObject({ ok: false });
    expect(await db.ligneBudget.count()).toBe(1);
  });

  it("refuse toute modification à un membre simple ou à un autre responsable", async () => {
    const { admin, ligne } = await semer();
    const { id } = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    for (const acteur of [await membre("transport"), await responsable("protocole")]) {
      await seConnecter(acteur);
      const resultats = await Promise.all([
        actions.creerLigneBudget({ commission: "transport", libelle: "Autre", montantPrevuFcfa: 1 }),
        actions.modifierLigneBudget({ ligneId: ligne.id, montantPrevuFcfa: 1 }),
        actions.supprimerLigneBudget(ligne.id),
        actions.saisirDepense(saisie(ligne.id)),
        actions.modifierDepense({ depenseId: id, montantFcfa: 1 }),
        actions.supprimerDepense(id),
        actions.validerDepense(id),
        actions.importerBudget({ contenu: "transport;Autre;1" }),
      ]);
      for (const r of resultats) expect(r.ok).toBe(false);
    }
    expect(await db.depense.findUniqueOrThrow({ where: { id } })).toMatchObject({
      montantFcfa: 100,
      modifieeParId: null,
      valideeParId: null,
    });
    expect(await db.ligneBudget.count()).toBe(1);
  });
});

describe("dépenses", () => {
  it("prévient les validateurs, sauf l'auteur, sans montant", async () => {
    const { admin, ligne } = await semer();
    const tresoriere = await tresorier();
    await responsable("transport");
    await tresorier({ actif: false });
    await seConnecter(admin);
    await creee(actions.saisirDepense(saisie(ligne.id, { montantFcfa: 700 })));
    const notifications = await db.notification.findMany();
    expect(notifications.map((n) => n.compteId)).toEqual([tresoriere.id]);
    expect(notifications[0].texte).not.toContain("700");
  });

  it("n'est validable ni par son auteur ni par quiconque l'a modifiée, même administrateur", async () => {
    const { admin, ligne } = await semer();
    const second = await administrateur();
    const chef = await responsable("transport");
    await seConnecter(admin);
    const propre = await creee(actions.saisirDepense(saisie(ligne.id)));
    await expect(actions.validerDepense(propre)).resolves.toMatchObject({ ok: false });

    await seConnecter(chef);
    const id = await creee(actions.saisirDepense(saisie(ligne.id)));
    await seConnecter(second);
    await creee(actions.modifierDepense({ depenseId: id, montantFcfa: 200 }));
    await expect(actions.validerDepense(id)).resolves.toMatchObject({ ok: false });
    // Une modification ultérieure par un autre ne lève pas l'interdiction.
    await seConnecter(chef);
    await creee(actions.modifierDepense({ depenseId: id, beneficiaire: "Fournisseur fictif" }));
    expect(await db.depense.findUniqueOrThrow({ where: { id } })).toMatchObject({ modifieeParId: chef.id });
    await seConnecter(second);
    await expect(actions.detailDepense(id)).resolves.toMatchObject({ droits: { valider: false } });
    await expect(actions.validerDepense(id)).resolves.toMatchObject({ ok: false });

    await seConnecter(admin);
    await creee(actions.validerDepense(id));
    await expect(actions.validerDepense(id)).resolves.toMatchObject({ ok: false });
  });

  it("se paie seulement après validation, puis n'est plus modifiable", async () => {
    const { admin, ligne } = await semer();
    const { id } = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    await seConnecter(await tresorier());
    await expect(actions.marquerDepensePayee(id)).resolves.toMatchObject({ ok: false });
    await creee(actions.validerDepense(id));
    await expect(actions.modifierDepense({ depenseId: id, montantFcfa: 1 })).resolves.toMatchObject({ ok: false });
    await expect(actions.supprimerDepense(id)).resolves.toMatchObject({ ok: false });
    await creee(actions.marquerDepensePayee(id));
    await expect(actions.marquerDepensePayee(id)).resolves.toMatchObject({ ok: false });
    expect(await db.depense.findUniqueOrThrow({ where: { id } })).toMatchObject({
      statut: "PAYEE",
      montantFcfa: 100,
    });
  });

  it("vérifie le droit sur la ligne de destination", async () => {
    const { admin, ligne } = await semer();
    const ailleurs = await ligneBudget({ auteurId: admin.id, commission: "protocole" });
    await seConnecter(await responsable("transport"));
    const id = await creee(actions.saisirDepense(saisie(ligne.id)));
    await expect(actions.modifierDepense({ depenseId: id, ligneId: ailleurs.id })).resolves.toMatchObject({
      ok: false,
    });
    await expect(actions.modifierDepense({ depenseId: id, ligneId: "inconnue" })).resolves.toMatchObject({
      ok: false,
      erreurs: { ligneId: [expect.any(String)] },
    });
    expect(await db.depense.findUniqueOrThrow({ where: { id } })).toMatchObject({ ligneId: ligne.id });
  });

  it("se supprime avant validation, sauf si une pièce y reste rattachée", async () => {
    const { admin, ligne } = await semer();
    const libre = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    const justifiee = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    await pieceJointe({ depenseId: justifiee.id, auteurId: admin.id });
    await seConnecter(admin);
    await creee(actions.supprimerDepense(libre.id));
    await expect(actions.supprimerDepense(justifiee.id)).resolves.toMatchObject({ ok: false });
    expect(await db.depense.count()).toBe(1);
  });
});

describe("import CSV", () => {
  it("accepte BOM, CRLF, en-tête et guillemets, sans rien doubler au second passage", async () => {
    await seConnecter(await tresorier());
    const contenu =
      '\uFEFFCommission;Libellé;Montant prévu\r\ntransport;"Cars ; navettes";1 000;\r\n;;\r\nGala et restauration;Traiteur fictif;0\r\n';
    await expect(actions.importerBudget({ contenu })).resolves.toEqual({ ok: true, creees: 2, ignorees: 0 });
    await expect(actions.importerBudget({ contenu })).resolves.toEqual({ ok: true, creees: 0, ignorees: 2 });
    expect(await db.ligneBudget.findMany({ orderBy: { montantPrevuFcfa: "asc" } })).toMatchObject([
      { commission: "gala-restauration", libelle: "Traiteur fictif", montantPrevuFcfa: 0 },
      { commission: "transport", libelle: "Cars ; navettes", montantPrevuFcfa: 1000 },
    ]);
  });

  it("rapporte les erreurs ligne par ligne et n'importe rien", async () => {
    const { admin } = await semer();
    await seConnecter(admin);
    const r = await actions.importerBudget({
      contenu: [
        "transport;Valide;10",
        "inconnue;Poste;10",
        "transport;X;1,5",
        "transport;Deux colonnes",
        "transport;valide;10",
        "transport;Ligne A;5",
        'transport;"Jamais fermé;10',
      ].join("\n"),
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erreurs)).toEqual(["ligne.2", "ligne.3", "ligne.4", "ligne.5", "ligne.6", "ligne.7"]);
    expect(r.erreurs["ligne.3"]).toHaveLength(2);
    expect(await db.ligneBudget.count()).toBe(1);
  });

  it("refuse un fichier vide, sans ligne ou trop gros", async () => {
    await seConnecter(await tresorier());
    for (const contenu of ["", "commission;libellé;montant\n", "a".repeat(200_001)]) {
      await expect(actions.importerBudget({ contenu })).resolves.toMatchObject({
        ok: false,
        erreurs: { contenu: [expect.any(String)] },
      });
    }
  });
});

describe("export CSV", () => {
  it("exporte pour tout compte actif, neutralise les cellules et journalise", async () => {
    const { admin } = await semer();
    await ligneBudget({ auteurId: admin.id, commission: "protocole", libelle: "=1+1" });
    const simple = await membre("scientifique");
    await seConnecter(simple);
    const reponse = await exporter();
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(reponse.headers.get("content-disposition")).toContain("attachment");
    const octets = new Uint8Array(await reponse.arrayBuffer());
    expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const texte = new TextDecoder().decode(octets);
    expect(texte).toContain('"Transport";"Ligne A";1000;0;0;1000;0;0\r\n');
    expect(texte).toContain('"Protocole";"\'=1+1"');
    expect(await db.journalAudit.findMany()).toMatchObject([
      { acteur: simple.id, action: "EXPORT_CSV", cible: "budget", details: "2 ligne(s) ; commission : toutes" },
    ]);

    const filtre = await (await exporter("?commission=transport")).text();
    expect(filtre).not.toContain("Protocole");
    expect((await exporter("?commission=inconnue")).status).toBe(400);
  });
});

describe("approbations et seuil", () => {
  const regler = async (seuilFcfa: number | string | null) => {
    await seConnecter(await administrateur());
    await expect(actions.reglerSeuilApprobation({ seuilFcfa })).resolves.toMatchObject({ ok: true });
  };

  /** Seuil à 1000 (sauf `null`), une dépense saisie par un responsable. */
  async function preparer(montantFcfa: number, seuil: number | null = 1000) {
    const { ligne } = await semer();
    if (seuil !== null) await regler(seuil);
    const chef = await responsable("transport");
    await seConnecter(chef);
    const id = await creee(actions.saisirDepense(saisie(ligne.id, { montantFcfa })));
    return { id, ligne, chef };
  }

  const approuver = async (acteur: { id: string }, id: string) => {
    await seConnecter(acteur);
    return actions.validerDepense(id);
  };

  const lue = (id: string) => db.depense.findUniqueOrThrow({ where: { id } });

  it.each([
    ["sous le seuil", 999, 1000],
    ["au seuil", 1000, 1000],
    ["seuil non défini", 1_000_000_000, null],
  ] as const)("une seule approbation suffit : %s", async (_cas, montant, seuil) => {
    const { id } = await preparer(montant, seuil);
    const caisse = await tresorier();
    await expect(approuver(caisse, id)).resolves.toEqual({ ok: true, id, validee: true });
    expect(await lue(id)).toMatchObject({ valideeParId: caisse.id });
    await expect(actions.detailDepense(id)).resolves.toMatchObject({
      approbations: [{ approbateur: { id: caisse.id }, le: expect.any(Date), annuleeLe: null }],
      approbationsRequises: 1,
      approbationsManquantes: 0,
    });
  });

  it("au-dessus du seuil : une approbation, puis celle d'un autre administrateur", async () => {
    const { id } = await preparer(1001);
    const premier = await administrateur();
    const second = await administrateur();
    await db.notification.deleteMany();
    await expect(approuver(premier, id)).resolves.toEqual({ ok: true, id, validee: false });
    expect((await lue(id)).valideeParId).toBeNull();

    // Seuls les autres administrateurs sont attendus.
    const attendus = (await db.notification.findMany()).map((n) => n.compteId);
    const admins = await db.compteComite.findMany({
      where: { role: "ADMINISTRATEUR", id: { not: premier.id } },
    });
    expect(attendus.sort()).toEqual(admins.map((a) => a.id).sort());

    await expect(actions.detailDepense(id)).resolves.toMatchObject({
      approbationsRequises: 2,
      approbationsManquantes: 1,
      administrateurRequis: true,
      droits: { valider: false, supprimer: false, modifier: true },
    });
    await expect(actions.marquerDepensePayee(id)).resolves.toMatchObject({ ok: false });
    await expect(actions.listerDepenses({ enAttente: true })).resolves.toMatchObject({ total: 1 });
    await expect(actions.syntheseBudget()).resolves.toMatchObject({
      global: { enAttenteValidationFcfa: 1001 },
    });
    // La même personne deux fois, puis un trésorier non administrateur.
    await expect(actions.validerDepense(id)).resolves.toMatchObject({
      ok: false,
      erreurs: { _global: [expect.stringContaining("déjà approuvé")] },
    });
    await expect(approuver(await tresorier(), id)).resolves.toMatchObject({
      ok: false,
      erreurs: { _global: [expect.stringContaining("administrateur")] },
    });

    await expect(approuver(second, id)).resolves.toEqual({ ok: true, id, validee: true });
    expect(await lue(id)).toMatchObject({ valideeParId: second.id });
    await expect(actions.detailDepense(id)).resolves.toMatchObject({
      approbations: [{ approbateur: { id: premier.id } }, { approbateur: { id: second.id } }],
      approbationsRequises: 2,
      approbationsManquantes: 0,
    });
  });

  it("refuse l'auteur, même administrateur, à la première comme à la seconde", async () => {
    const { ligne } = await semer();
    await regler(10);
    const auteur = await administrateur();
    await seConnecter(auteur);
    const id = await creee(actions.saisirDepense(saisie(ligne.id)));
    await expect(actions.validerDepense(id)).resolves.toMatchObject({ ok: false });
    await expect(approuver(await tresorier(), id)).resolves.toMatchObject({ validee: false });
    await expect(approuver(auteur, id)).resolves.toMatchObject({ ok: false });
    expect(await db.approbationDepense.count()).toBe(1);
  });

  it("annule les approbations à la modification, les garde dans l'historique", async () => {
    const { id, chef } = await preparer(1001);
    const caisse = await tresorier();
    await approuver(caisse, id);
    await db.notification.updateMany({ data: { lueLe: new Date() } });
    await seConnecter(chef);
    await creee(actions.modifierDepense({ depenseId: id, montantFcfa: 2000 }));
    await expect(actions.detailDepense(id)).resolves.toMatchObject({
      approbations: [{ annuleeLe: expect.any(Date), annuleePar: { id: chef.id } }],
      approbationsManquantes: 2,
      droits: { supprimer: false },
    });
    await expect(actions.supprimerDepense(id)).resolves.toMatchObject({ ok: false });
    expect(
      await db.notification.count({ where: { compteId: caisse.id, lueLe: null } }),
    ).toBe(1);
    // Le même trésorier peut approuver la nouvelle version.
    await expect(approuver(caisse, id)).resolves.toMatchObject({ ok: true, validee: false });
    await expect(approuver(await administrateur(), id)).resolves.toMatchObject({ validee: true });
  });

  it("reste correcte quand deux administrateurs approuvent en même temps", async () => {
    const { id } = await preparer(1001);
    await seConnecter(await administrateur());
    const doubles = await Promise.all([actions.validerDepense(id), actions.validerDepense(id)]);
    expect(doubles.map((r) => r.ok).sort()).toEqual([false, true]);
    await db.approbationDepense.deleteMany();
    const [a, b] = [await administrateur(), await administrateur()];
    const resultats = await Promise.all(
      [a, b].map(async (compte) => service.valider(await profilDe(compte), id)),
    );
    expect(resultats.map((r) => r.validee).sort()).toEqual([false, true]);
    expect(await db.approbationDepense.count()).toBe(2);
  });

  it("changer le seuil ne valide ni n'invalide rien", async () => {
    const { id } = await preparer(1001);
    await approuver(await tresorier(), id);
    await regler("");
    expect((await lue(id)).valideeParId).toBeNull();
    await expect(actions.detailDepense(id)).resolves.toMatchObject({
      approbationsRequises: 1,
      approbationsManquantes: 1,
    });
    // L'exigence du moment s'applique à l'approbation suivante.
    await expect(approuver(await tresorier(), id)).resolves.toMatchObject({ validee: true });
    await regler(0);
    expect((await lue(id)).valideeParId).not.toBeNull();
    await expect(actions.detailDepense(id)).resolves.toMatchObject({ approbationsManquantes: 0 });
  });

  it("réserve le réglage du seuil à l'administrateur et le journalise", async () => {
    for (const acteur of [await tresorier(), await responsable("transport"), await compte()]) {
      await seConnecter(acteur);
      await expect(actions.reglerSeuilApprobation({ seuilFcfa: 1 })).resolves.toMatchObject({
        ok: false,
      });
      await expect(actions.lireSeuilApprobation()).resolves.toEqual({
        ok: true,
        seuilFcfa: null,
        droits: { regler: false },
      });
    }
    expect(await db.reglageBudget.count()).toBe(0);

    await seConnecter(await administrateur());
    for (const entree of [{}, { seuilFcfa: -1 }, { seuilFcfa: "1,5" }]) {
      await expect(actions.reglerSeuilApprobation(entree)).resolves.toMatchObject({
        ok: false,
        erreurs: { seuilFcfa: [expect.any(String)] },
      });
    }
    await expect(actions.reglerSeuilApprobation({ seuilFcfa: "250 000" })).resolves.toEqual({
      ok: true,
      seuilFcfa: 250_000,
    });
    await expect(actions.reglerSeuilApprobation({ seuilFcfa: null })).resolves.toEqual({
      ok: true,
      seuilFcfa: null,
    });
    await expect(actions.lireSeuilApprobation()).resolves.toMatchObject({ seuilFcfa: null });
    const traces = await db.journalAudit.findMany({
      where: { action: "SEUIL_APPROBATION_MODIFIE" },
      orderBy: { createdAt: "asc" },
    });
    expect(traces.map((t) => t.details).sort()).toEqual(
      ["avant\u00A0: 250000\u00A0; après\u00A0: aucun", "avant\u00A0: aucun\u00A0; après\u00A0: 250000"].sort(),
    );
  });
});

describe("export CSV : erreur imprévue", () => {
  it("répond 500 sans détail", async () => {
    await seConnecter(await administrateur());
    const console_ = vi.spyOn(console, "error").mockImplementation(() => {});
    const panne = vi
      .spyOn(exportBudget, "exporterBudget")
      .mockRejectedValueOnce(new Error("détail secret"));
    const reponse = await exporter();
    expect(reponse.status).toBe(500);
    const corps = await reponse.text();
    expect(JSON.parse(corps)).toMatchObject({ ok: false, erreurs: {} });
    expect(corps).not.toContain("secret");
    expect(console_.mock.calls.flat().join(" ")).not.toContain("secret");
    panne.mockRestore();
    console_.mockRestore();
  });
});

describe("modification sans changement", () => {
  /** Dépense partiellement approuvée : toute écriture annulerait l'approbation. */
  async function approuveeUneFois() {
    const { admin, ligne } = await semer();
    const chef = await responsable("transport");
    const { id } = await depense({
      ligneId: ligne.id,
      saisieParId: chef.id,
      beneficiaire: "Fournisseur fictif",
    });
    await db.approbationDepense.create({ data: { depenseId: id, approbateurId: admin.id } });
    const lire = () => db.depense.findUniqueOrThrow({ where: { id } });
    return { admin, chef, ligne, id, lire };
  }

  it.each([
    ["appel vide", () => ({})],
    [
      "valeurs identiques",
      (ligneId: string) => ({
        ligneId,
        libelle: "  Dépense fictive ",
        montantFcfa: "100",
        date: "2027-03-15",
        beneficiaire: "Fournisseur fictif",
      }),
    ],
  ])("n'écrit, ne trace et n'annule rien : %s", async (_cas, champs) => {
    const { chef, ligne, id, lire } = await approuveeUneFois();
    const avant = await lire();
    await seConnecter(chef);
    await expect(actions.modifierDepense({ depenseId: id, ...champs(ligne.id) })).resolves.toEqual(
      { ok: true, id },
    );
    expect(await lire()).toEqual(avant);
    expect(await db.journalAudit.count({ where: { cible: id } })).toBe(0);
    expect(await db.approbationDepense.count({ where: { annuleeLe: null } })).toBe(1);
    expect(await db.notification.count()).toBe(0);
  });

  it.each([
    ["montant", { montantFcfa: 101 }],
    ["bénéficiaire effacé", { beneficiaire: "" }],
    ["date", { date: "2027-03-16" }],
  ])("un changement réel annule l'approbation : %s", async (_cas, champs) => {
    const { chef, id, lire } = await approuveeUneFois();
    await seConnecter(chef);
    await creee(actions.modifierDepense({ depenseId: id, ...champs }));
    expect((await lire()).modifieeParId).toBe(chef.id);
    expect(await db.approbationDepense.count({ where: { annuleeLe: null } })).toBe(0);
  });

  it("vérifie les droits même sans changement", async () => {
    const { id } = await approuveeUneFois();
    await seConnecter(await membre("transport"));
    await expect(actions.modifierDepense({ depenseId: id })).resolves.toMatchObject({ ok: false });
  });
});

describe("annulation d'une dépense", () => {
  const MOTIF = "Commande fictive abandonnée";

  const ETATS = {
    engagée: {},
    "partiellement approuvée": {},
    validée: { validee: true },
    payée: { validee: true, statut: "PAYEE" },
  } as const;

  async function preparer(etat: keyof typeof ETATS = "engagée") {
    const { admin, ligne } = await semer();
    const chef = await responsable("transport");
    const { validee, statut } = { validee: false, statut: "ENGAGEE" as const, ...ETATS[etat] };
    const { id } = await depense({
      ligneId: ligne.id,
      saisieParId: chef.id,
      montantFcfa: 987,
      statut,
      ...(validee && { valideeParId: admin.id, valideeLe: new Date() }),
    });
    if (etat === "partiellement approuvée") {
      await db.approbationDepense.create({ data: { depenseId: id, approbateurId: admin.id } });
    }
    const lire = () => db.depense.findUniqueOrThrow({ where: { id } });
    const annuler = () => actions.annulerDepense({ depenseId: id, motif: MOTIF });
    return { admin, chef, ligne, id, lire, annuler };
  }

  it.each(Object.keys(ETATS) as (keyof typeof ETATS)[])(
    "est permise à l'administrateur, dépense %s : visible mais hors totaux",
    async (etat) => {
      const { admin, ligne, id, lire, annuler } = await preparer(etat);
      await depense({ ligneId: ligne.id, saisieParId: admin.id, montantFcfa: 100 });
      const avant = await lire();
      await seConnecter(admin);
      await expect(annuler()).resolves.toEqual({ ok: true, id });

      // Le reste de la dépense ne bouge pas.
      expect(await lire()).toMatchObject({
        statut: avant.statut,
        valideeParId: avant.valideeParId,
        annuleeParId: admin.id,
        motifAnnulation: MOTIF,
      });
      const attendu = {
        engageFcfa: 100,
        payeFcfa: 0,
        enAttenteValidationFcfa: 100,
        resteFcfa: 900,
        annuleFcfa: 987,
      };
      await expect(actions.syntheseBudget()).resolves.toMatchObject({ global: attendu });
      await expect(actions.budgetCommission("transport")).resolves.toMatchObject({
        ...attendu,
        lignes: [attendu],
      });
      const csv = await (await exporter()).text();
      expect(csv).toContain('"Transport";"Ligne A";1000;100;0;900;100;987\r\n');

      await seConnecter(await compte());
      await expect(actions.detailDepense(id)).resolves.toMatchObject({
        annulation: { par: { id: admin.id }, le: expect.any(Date), motif: MOTIF },
        approbationsManquantes: 0,
        administrateurRequis: false,
        droits: { modifier: false, supprimer: false, valider: false, payer: false, annuler: false },
      });
      await expect(actions.listerDepenses()).resolves.toMatchObject({ total: 2 });
      await expect(actions.listerDepenses({ enAttente: true })).resolves.toMatchObject({
        total: 1,
        elements: [{ annulation: null }],
      });
    },
  );

  it.each(Object.keys(ETATS) as (keyof typeof ETATS)[])(
    "fige la dépense %s, même pour un administrateur",
    async (etat) => {
      const { admin, chef, id, lire, annuler } = await preparer(etat);
      const piece = await pieceJointe({ depenseId: id, auteurId: chef.id });
      await seConnecter(admin);
      await creee(annuler());
      const avant = await lire();
      const autre = await administrateur();
      for (const acteur of [admin, autre, chef]) {
        await seConnecter(acteur);
        const resultats = [
          await actions.modifierDepense({ depenseId: id, montantFcfa: 1 }),
          await actions.modifierDepense({ depenseId: id }),
          await actions.validerDepense(id),
          await actions.marquerDepensePayee(id),
          await actions.supprimerDepense(id),
          await annuler(),
          await supprimerPieceJointe(piece.id),
        ];
        for (const r of resultats) expect(r.ok).toBe(false);
      }
      // « Conservée » n'est dit qu'à qui avait le droit de la supprimer.
      const conservee = "Une dépense annulée est conservée\u00A0: elle ne se supprime pas.";
      await seConnecter(admin);
      await expect(actions.supprimerDepense(id)).resolves.toMatchObject({
        erreurs: { _global: [conservee] },
      });
      await seConnecter(await membre("transport"));
      const refus = await actions.supprimerDepense(id);
      expect(refus.ok).toBe(false);
      expect(JSON.stringify(refus)).not.toContain("annulée");
      await expect(verifierAjout(admin.id, { type: "depense", id })).rejects.toThrow("annulée");
      expect(await lire()).toEqual(avant);
      expect(await db.pieceJointe.findUniqueOrThrow({ where: { id: piece.id } })).toMatchObject({
        supprimeeLe: null,
      });
    },
  );

  it("est refusée à la trésorerie, au responsable, au membre et sans session", async () => {
    const { chef, lire, annuler } = await preparer();
    const avant = await lire();
    for (const acteur of [await tresorier(), chef, await membre("transport"), await compte()]) {
      await seConnecter(acteur);
      await expect(annuler()).resolves.toMatchObject({ ok: false });
    }
    seDeconnecter();
    await expect(annuler()).resolves.toMatchObject({
      ok: false,
      erreurs: { _global: ["Accès refusé."] },
    });
    expect(await lire()).toEqual(avant);
    expect(await db.journalAudit.count({ where: { action: "DEPENSE_ANNULEE" } })).toBe(0);
  });

  it("exige un motif", async () => {
    const { admin, id, lire } = await preparer();
    await seConnecter(admin);
    for (const motif of [undefined, "", "   ", "ab", "a".repeat(501)]) {
      await expect(actions.annulerDepense({ depenseId: id, motif })).resolves.toMatchObject({
        ok: false,
        erreurs: { motif: [expect.any(String)] },
      });
    }
    expect((await lire()).annuleeLe).toBeNull();
    await expect(
      actions.annulerDepense({ depenseId: "inconnue", motif: MOTIF }),
    ).resolves.toMatchObject({ ok: false, erreurs: { _global: ["Dépense introuvable."] } });
  });

  it("journalise sans montant ni motif, et clôt les demandes d'approbation non lues", async () => {
    const { admin, ligne, id, annuler } = await preparer();
    const autre = await depense({ ligneId: ligne.id, saisieParId: admin.id });
    const caisse = await tresorier();
    const demande = { compteId: caisse.id, type: "DEPENSE_A_VALIDER", texte: "Fictif" } as const;
    await db.notification.createMany({
      data: [
        { ...demande, depenseId: id },
        { ...demande, depenseId: autre.id },
      ],
    });
    await seConnecter(admin);
    await creee(annuler());

    const nonLues = await db.notification.findMany({ where: { lueLe: null } });
    expect(nonLues.map((n) => n.depenseId)).toEqual([autre.id]);
    expect(await db.notification.count()).toBe(2);
    const traces = await db.journalAudit.findMany({ where: { cible: id } });
    expect(traces).toMatchObject([
      { acteur: admin.id, action: "DEPENSE_ANNULEE", details: "commission\u00A0: transport" },
    ]);
  });
});

describe("décompte des dépenses à approuver", () => {
  /** Ce que la pastille obtenait en lisant toute la liste. */
  async function selonLaListe(): Promise<number> {
    let nombre = 0;
    for (let page = 1, pages = 1; page <= pages; page += 1) {
      const lue = await actions.listerDepenses({ enAttente: true, page, parPage: 2 });
      if (!lue.ok) throw new Error(JSON.stringify(lue.erreurs));
      nombre += lue.elements.filter(({ droits }) => droits.valider).length;
      pages = lue.pages;
    }
    return nombre;
  }

  it("égale les droits.valider de la liste, pour chaque profil", async () => {
    const { admin, ligne } = await semer();
    const autreAdmin = await administrateur();
    const tresor = await tresorier();
    const resp = await responsable("transport");
    const simple = await sansCommission();
    const creer = (surcharges: Record<string, unknown> = {}) =>
      depense({ ligneId: ligne.id, saisieParId: admin.id, ...surcharges });

    await creer();
    await creer({ saisieParId: tresor.id });
    await creer({ modifieeParId: autreAdmin.id });
    // Modifiée un jour par le trésorier, puis par un autre : seul le journal le sait.
    const retouchee = await creer({ modifieeParId: admin.id });
    await db.journalAudit.create({
      data: { acteur: tresor.id, action: "DEPENSE_MODIFIEE", cible: retouchee.id },
    });
    // Au-delà du seuil, déjà approuvée une fois : un administrateur différent.
    const grosse = await creer({ montantFcfa: 5000 });
    await db.approbationDepense.create({
      data: { depenseId: grosse.id, approbateurId: autreAdmin.id },
    });
    await creer({ valideeParId: autreAdmin.id, valideeLe: new Date() });
    await creer({ annuleeLe: new Date(), annuleeParId: admin.id, motifAnnulation: "Fictif" });
    await db.reglageBudget.create({
      data: { id: "budget", seuilSecondeApprobationFcfa: 1000, modifieParId: admin.id },
    });

    const attendus = [
      [admin, 1],
      [autreAdmin, 3],
      [tresor, 2],
      [resp, 0],
      [simple, 0],
    ] as const;
    for (const [compte, attendu] of attendus) {
      await seConnecter(compte);
      expect(await selonLaListe()).toBe(attendu);
      await expect(actions.compterDepensesAApprouver()).resolves.toEqual({
        ok: true,
        nombre: attendu,
      });
    }
  });
});
