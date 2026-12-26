import { compteComite, viderBase } from "./helpers/base";

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ZodType } from "zod";

const garde = vi.hoisted(() => ({ requireAdmin: vi.fn(), estAdminConnecte: vi.fn() }));
const comite = vi.hoisted(() => ({
  validerPaiementDeclare: vi.fn(),
  refuserPaiementDeclare: vi.fn(),
  annulerInscription: vi.fn(),
  reverifierPaiement: vi.fn(),
}));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/garde", () => garde);
vi.mock("@/server/paiement/comite", () => comite);
vi.mock("next/cache", () => cache);

import { GET } from "@/app/api/admin/export/route";
import * as actions from "@/server/actions/admin";
import { celluleCsv, telephoneCsv } from "@/server/admin/csv";
import { filtresDossiersSchema, paginationSchema } from "@/server/admin/schemas";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { erreursZod } from "@/server/types";

const ACTEUR = "comite-fictif";

function participant(surcharges: Record<string, unknown> = {}) {
  return {
    nom: "Essai",
    prenoms: "Participant",
    email: "participant@example.test",
    telephone: "+2250700000001",
    qualite: "ROTARIEN" as const,
    club: "Club Fictif",
    formule: "PACK_GALA" as const,
    tarifFcfa: 70_000,
    tailleTshirt: "L" as const,
    jourArrivee: "VENDREDI" as const,
    modeTransport: "CAR_DE_CLUB" as const,
    hebergement: "NON_DECIDE" as const,
    ...surcharges,
  };
}

async function semer() {
  const payeur = {
    payeurNom: "Essai",
    payeurPrenoms: "Payeur",
    payeurEmail: "payeur@example.test",
    payeurTelephone: "+2250700000002",
  };
  await db.dossierInscription.create({
    data: {
      ...payeur,
      reference: "DAL-AAAAAAAA",
      type: "GROUPE",
      statut: "PAYE",
      montantTotalFcfa: 100_000,
      createdAt: new Date("2026-12-01T10:30:00Z"),
      participants: {
        create: [
          participant({ nom: "Testé", prenoms: "Éprouvé", club: "Daloa Étoile" }),
          participant({
            nom: '=HYPERLINK("http://example.test")',
            prenoms: 'Fictif "Fi"; dit',
            club: "Autre Club",
            formule: "ROTARACT",
          }),
        ],
      },
      paiements: {
        create: [
          { prestataire: "DECLARE", montantFcfa: 100_000, statut: "CONFIRME", transactionId: "T1" },
          { prestataire: "DECLARE", montantFcfa: 5_000, statut: "ECHOUE", transactionId: "T2" },
        ],
      },
    },
  });
  await db.dossierInscription.create({
    data: {
      ...payeur,
      reference: "DAL-BBBBBBBB",
      type: "INDIVIDUELLE",
      statut: "ANNULE",
      montantTotalFcfa: 70_000,
      createdAt: new Date("2026-12-02T10:00:00Z"),
      participants: { create: [participant({ nom: "Factice" })] },
      paiements: {
        create: [
          { prestataire: "DECLARE", montantFcfa: 70_000, statut: "CONFIRME", transactionId: "T3" },
        ],
      },
    },
  });
  await db.inscriptionClub.create({
    data: {
      reference: "CLB-CCCCCCCC",
      nomClub: "Rotary Fictif d'Été",
      ville: "Ville Fictive",
      contactNom: "Essai",
      contactPrenoms: "Contact",
      contactFonction: "Secrétaire",
      contactEmail: "contact@example.test",
      contactTelephone: "+2250700000003",
      montantFcfa: 50_000,
      statut: "PAIEMENT_A_VERIFIER",
      paiements: {
        create: {
          id: "paiement-a-verifier",
          prestataire: "DECLARE",
          montantFcfa: 50_000,
          statut: "A_VERIFIER",
          transactionId: "T4",
        },
      },
    },
  });
  await db.journalAudit.create({
    data: { acteur: ACTEUR, action: "ESSAI", cible: "DAL-AAAAAAAA" },
  });
  await db.contactMessage.create({
    data: { nom: "Essai", prenoms: "Message", email: "m@example.test", sujet: "s", message: "m" },
  });
  await db.partnerRequest.create({
    data: {
      organisation: "Organisation Fictive",
      nomContact: "Essai",
      email: "p@example.test",
      telephone: "+2250700000004",
      formatInteret: "AUTRE",
      message: "m",
    },
  });
}

function exporter(requete: string) {
  return GET(new Request(`http://localhost/api/admin/export${requete}`));
}

async function references(filtres: object) {
  const resultat = await actions.listerDossiers(filtres);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.elements.map((d) => d.reference);
}

beforeEach(async () => {
  vi.clearAllMocks();
  garde.requireAdmin.mockResolvedValue({
    acteur: ACTEUR,
    role: "MEMBRE",
    nom: "Compte Fictif",
  });
  await viderBase();
  await semer();
});

describe("sans session", () => {
  beforeEach(() => {
    garde.requireAdmin.mockRejectedValue(new AccesRefuseError());
  });

  const exportees = Object.entries(actions) as [string, (...a: unknown[]) => unknown][];

  it("recense toutes les actions", () => {
    expect(exportees).toHaveLength(12);
  });

  it.each(exportees)("%s refuse", async (_nom, action) => {
    await expect(action("DAL-AAAAAAAA", "motif")).resolves.toEqual({
      ok: false,
      erreurs: { _global: ["Accès refusé."] },
    });
    expect(garde.requireAdmin).toHaveBeenCalledOnce();
    for (const fonction of Object.values(comite)) expect(fonction).not.toHaveBeenCalled();
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });

  it("l'export répond 401 et ne journalise rien", async () => {
    const reponse = await exporter("?type=participants");
    expect(reponse.status).toBe(401);
    expect(reponse.headers.get("Cache-Control")).toBe("no-store");
    expect(await reponse.text()).not.toContain("example.test");
    expect(await db.journalAudit.count()).toBe(1);
  });

  it("une panne inattendue n'ouvre pas l'accès", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    garde.requireAdmin.mockRejectedValue(new Error("panne fictive"));
    await expect(actions.statistiques()).resolves.toEqual({
      ok: false,
      erreurs: { _global: [ERREUR_INATTENDUE] },
    });
    expect(erreur.mock.calls.flat().join(" ")).not.toContain("panne fictive");
    await expect(exporter("?type=clubs")).rejects.toThrow("panne fictive");
    erreur.mockRestore();
  });
});

describe("listes et détails", () => {
  it("filtre les dossiers", async () => {
    expect(await references({})).toEqual(["DAL-BBBBBBBB", "DAL-AAAAAAAA"]);
    expect(await references({ statut: "PAYE" })).toEqual(["DAL-AAAAAAAA"]);
    expect(await references({ typeDossier: "INDIVIDUELLE" })).toEqual(["DAL-BBBBBBBB"]);
    expect(await references({ formule: "ROTARACT" })).toEqual(["DAL-AAAAAAAA"]);
    expect(await references({ club: "daloa etoile" })).toEqual(["DAL-AAAAAAAA"]);
    // La formule et le club doivent concerner la même personne.
    expect(await references({ club: "daloa", formule: "ROTARACT" })).toEqual([]);
    expect(await references({ statut: "", recherche: "  " })).toHaveLength(2);
  });

  it.each([
    ["TESTE", "DAL-AAAAAAAA"],
    ["eprouve teste", "DAL-AAAAAAAA"],
    ["factice", "DAL-BBBBBBBB"],
    ["dal-bbbb", "DAL-BBBBBBBB"],
  ])("recherche « %s » sans tenir compte de la casse ni des accents", async (q, ref) => {
    expect(await references({ recherche: q })).toEqual([ref]);
  });

  it("cherche par téléphone et e-mail, sans joker", async () => {
    expect(await references({ recherche: "07 00 00 00 02" })).toHaveLength(2);
    expect(await references({ recherche: "+225 0700000002" })).toHaveLength(2);
    expect(await references({ recherche: "payeur@" })).toHaveLength(2);
    expect(await references({ recherche: "%" })).toEqual([]);
  });

  it("borne la pagination et refuse les filtres invalides", async () => {
    const page = await actions.listerDossiers({ parPage: "1", page: "2" });
    expect(page).toMatchObject({ ok: true, total: 2, pages: 2, page: 2 });
    expect(page.ok && page.elements[0]).toMatchObject({
      reference: "DAL-AAAAAAAA",
      nombreParticipants: 2,
      clubs: expect.arrayContaining(["Daloa Étoile", "Autre Club"]),
    });
    for (const filtres of [{ parPage: 101 }, { page: 0 }, { statut: "INCONNU" }]) {
      expect((await actions.listerDossiers(filtres)).ok).toBe(false);
    }
    expect(await actions.detailDossier(42)).toMatchObject({
      ok: false,
      erreurs: { reference: expect.any(Array) },
    });
  });

  it("répond en français à une entrée non-objet ou à une valeur invalide", () => {
    const lire = (schema: ZodType, valeur: unknown) => {
      const lu = schema.safeParse(valeur);
      return lu.success ? {} : erreursZod(lu.error);
    };
    const invalide = { _global: ["La valeur saisie n’est pas valide."] };
    for (const valeur of ["texte", 42, [], true]) {
      expect(lire(filtresDossiersSchema, valeur)).toEqual(invalide);
      expect(lire(paginationSchema, valeur)).toEqual(invalide);
    }
    expect(lire(filtresDossiersSchema, null)).toEqual({
      _global: ["Ce champ est obligatoire."],
    });
    expect(lire(filtresDossiersSchema, { statut: "INCONNU" })).toEqual({
      statut: ["Choisissez une valeur dans la liste."],
    });
    expect(lire(paginationSchema, { parPage: 101 })).toEqual({
      parPage: ["Le nombre de lignes par page va de 1 à 100."],
    });
  });

  it("filtre les clubs", async () => {
    for (const filtres of [{ club: "ete" }, { statut: "PAIEMENT_A_VERIFIER" }, { recherche: "contact@" }]) {
      expect(await actions.listerInscriptionsClub(filtres)).toMatchObject({ total: 1 });
    }
    expect(await actions.listerInscriptionsClub({ statut: "PAYE" })).toMatchObject({ total: 0 });
  });

  it("donne le détail avec paiements et journal", async () => {
    const compte = await compteComite({ nom: "Compte Fictif Un" });
    await db.journalAudit.create({
      data: { acteur: compte.id, action: "ESSAI", cible: "DAL-AAAAAAAA" },
    });
    const dossier = await actions.detailDossier("dal-aaaaaaaa");
    if (!dossier.ok) throw new Error("détail attendu");
    expect(dossier.dossier.participants).toHaveLength(2);
    expect(dossier.dossier.paiements).toHaveLength(2);
    // Seul un acteur qui est un compte du comité porte un nom.
    expect(dossier.journal.map((l) => [l.acteur, l.acteurNom])).toEqual([
      [ACTEUR, null],
      [compte.id, "Compte Fictif Un"],
    ]);
    const club = await actions.detailInscriptionClub("CLB-CCCCCCCC");
    expect(club.ok && club.inscription.paiements).toHaveLength(1);
    expect((await actions.detailDossier("DAL-ZZZZZZZZ")).ok).toBe(false);
    expect((await actions.detailInscriptionClub("CLB-ZZZZZZZZ")).ok).toBe(false);
  });

  it("liste les paiements à vérifier, les messages et les demandes", async () => {
    expect(await actions.listerPaiementsAVerifier()).toMatchObject({
      total: 1,
      elements: [{ id: "paiement-a-verifier", cible: { genre: "CLUB", reference: "CLB-CCCCCCCC" } }],
    });
    expect(await actions.listerMessagesContact()).toMatchObject({ total: 1 });
    await connecterCompte({ role: "ADMINISTRATEUR" });
    expect(await actions.listerDemandesPartenariat()).toMatchObject({ total: 1 });
  });

  /** La session désigne un compte relu en base, avec ces droits. */
  async function connecterCompte(champs: {
    role?: "ADMINISTRATEUR";
    sponsoring?: boolean;
    tresorerie?: boolean;
  }) {
    const { id } = await compteComite();
    await db.compteComite.update({ where: { id }, data: champs });
    garde.requireAdmin.mockResolvedValue({ acteur: id, role: champs.role ?? "MEMBRE" });
  }

  it.each([
    ["un administrateur", { role: "ADMINISTRATEUR" }, true],
    ["un habilité sponsoring", { sponsoring: true }, true],
    ["un membre simple", {}, false],
    ["la trésorerie", { tresorerie: true }, false],
  ] as const)("demandes de partenariat : %s", async (_, champs, admis) => {
    await connecterCompte(champs);
    const resultat = await actions.listerDemandesPartenariat();
    if (admis) expect(resultat).toMatchObject({ ok: true, total: 1 });
    else expect(resultat).toEqual({ ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } });
  });

  it("demandes de partenariat : sans session, refus inchangé", async () => {
    garde.requireAdmin.mockRejectedValue(new AccesRefuseError());
    await expect(actions.listerDemandesPartenariat()).resolves.toEqual({
      ok: false,
      erreurs: { _global: ["Accès refusé."] },
    });
  });

  it("calcule les statistiques", async () => {
    expect(await actions.statistiques()).toMatchObject({
      ok: true,
      participants: {
        total: 2,
        parStatut: { PAYE: 2, ANNULE: 1 },
        parFormule: {
          PACK_GALA: { total: 1, parStatut: { PAYE: 1, ANNULE: 1 } },
          ROTARACT: { total: 1 },
          SIMPLE: { total: 0 },
        },
      },
      dossiers: { total: 1, parStatut: { PAYE: 1, ANNULE: 1 } },
      clubs: { total: 1, parStatut: { PAIEMENT_A_VERIFIER: 1, PAYE: 0 } },
      totalEncaisseFcfa: 170_000,
      dontEncaisseSurAnnulesFcfa: 70_000,
    });
  });
});

describe("décisions du comité", () => {
  beforeEach(() => {
    for (const fonction of Object.values(comite)) {
      fonction.mockResolvedValue({ ok: true, reference: "CLB-CCCCCCCC" });
    }
  });

  it("transmet l'acteur de la session et le motif", async () => {
    await actions.validerPaiement("paiement-a-verifier");
    await actions.refuserPaiement("paiement-a-verifier", "  Introuvable  ");
    await actions.annulerParReference("clb-cccccccc", "");
    comite.reverifierPaiement.mockResolvedValue({
      ok: true,
      reference: "CLB-CCCCCCCC",
      statut: "CONFIRME",
    });
    await expect(actions.reverifierPaiement("paiement-a-verifier")).resolves.toEqual({
      ok: true,
      reference: "CLB-CCCCCCCC",
      statut: "CONFIRME",
    });
    expect(comite.reverifierPaiement).toHaveBeenCalledWith("paiement-a-verifier", ACTEUR);
    expect(comite.validerPaiementDeclare).toHaveBeenCalledWith("paiement-a-verifier", ACTEUR);
    expect(comite.refuserPaiementDeclare).toHaveBeenCalledWith(
      "paiement-a-verifier",
      ACTEUR,
      "Introuvable",
    );
    expect(comite.annulerInscription).toHaveBeenCalledWith("CLB-CCCCCCCC", ACTEUR, undefined);
    expect(cache.revalidatePath).toHaveBeenCalledTimes(4);
  });

  it("rejette les entrées invalides", async () => {
    expect((await actions.validerPaiement({ id: "x" })).ok).toBe(false);
    expect(await actions.reverifierPaiement("../x")).toMatchObject({
      ok: false,
      erreurs: { paiementId: expect.any(Array) },
    });
    expect((await actions.refuserPaiement("a", "x".repeat(501))).ok).toBe(false);
    expect((await actions.annulerParReference("")).ok).toBe(false);
    for (const fonction of Object.values(comite)) expect(fonction).not.toHaveBeenCalled();
  });

  it("convertit une erreur imprévue du traitement sans la laisser sortir", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    comite.validerPaiementDeclare.mockRejectedValueOnce(new Error("panne fictive"));
    await expect(actions.validerPaiement("paiement-a-verifier")).resolves.toEqual({
      ok: false,
      erreurs: { _global: [ERREUR_INATTENDUE] },
    });
    expect(erreur.mock.calls.flat().join(" ")).not.toContain("panne fictive");
    erreur.mockRestore();
  });
});

describe("export CSV", () => {
  it("produit un fichier daté, avec BOM, point-virgule et CRLF", async () => {
    const reponse = await exporter("?type=participants&statut=PAYE");
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(reponse.headers.get("Cache-Control")).toBe("no-store");
    expect(reponse.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="daloa2028-participants-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const octets = new Uint8Array(await reponse.arrayBuffer());
    expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const texte = new TextDecoder().decode(octets);
    const lignes = texte.split("\r\n");
    expect(lignes).toHaveLength(4);
    expect(lignes[0]).toContain('"Référence du dossier";"Type d\'inscription"');
    expect(texte).toContain(`"'=HYPERLINK(""http://example.test"")";"Fictif ""Fi""; dit"`);
    expect(texte).toContain('"(+225) 07 00 00 00 01"');
    expect(texte).toContain('"01/12/2026 10:30"');
    expect(texte).not.toContain("Factice");
  });

  it("applique formule et club aux lignes", async () => {
    const texte = await (await exporter("?type=participants&formule=ROTARACT")).text();
    expect(texte.split("\r\n")).toHaveLength(3);
    expect(texte).not.toContain("Testé");
  });

  it("exporte les clubs et journalise sans recopier la saisie libre", async () => {
    const texte = await (await exporter("?type=clubs&recherche=contact%40")).text();
    expect(texte).toContain('"CLB-CCCCCCCC";"Paiement à vérifier"');
    expect(texte).toContain(";50000;");
    const trace = await db.journalAudit.findFirstOrThrow({ where: { action: "EXPORT_CSV" } });
    expect(trace).toMatchObject({
      acteur: ACTEUR,
      cible: "clubs",
      details: "1 ligne(s) ; filtres : recherche",
    });
  });

  it("refuse un type ou un filtre invalide", async () => {
    for (const requete of ["", "?type=budget", "?type=clubs&statut=INCONNU"]) {
      expect((await exporter(requete)).status).toBe(400);
    }
  });

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx", "  =1", " \t=1", "＝1"])(
    "neutralise %j",
    (valeur) => {
      expect(celluleCsv(valeur)).toBe(`"'${valeur}"`);
    },
  );

  it("garde les téléphones en texte", () => {
    expect(celluleCsv(telephoneCsv("+2250700000001"))).toBe('"(+225) 07 00 00 00 01"');
    expect(telephoneCsv("0700000001")).toBe("'0700000001");
  });
});
