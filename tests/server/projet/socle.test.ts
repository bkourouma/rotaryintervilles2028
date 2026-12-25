import {
  activite,
  administrateur,
  commentaire,
  compte,
  compteRendu,
  depense,
  jalon,
  ligneBudget,
  membre,
  profilDe,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderProjet,
} from "./helpers";

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import * as enums from "@/generated/prisma/enums";
import { db } from "@/server/db";
import * as constantesDocuments from "@/server/documents/constantes";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import {
  AccesRefuseError,
  avecProfil,
  ecritureProjet,
  ErreurMetier,
  lectureProjet,
} from "@/server/projet/action";
import * as constantes from "@/server/projet/constantes";
import * as dates from "@/server/projet/dates";
import { DROITS_INSUFFISANTS, exiger } from "@/server/projet/droits";
import { notifier } from "@/server/projet/notifier";
import {
  chargerProfil,
  exigerProfil,
  listerProfils,
  profilConnecte,
} from "@/server/projet/profil";
import * as schemas from "@/server/projet/validation/commun";
import * as constantesInscription from "@/server/validation/constantes";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);
afterEach(() => {
  vi.clearAllMocks();
});

describe("migration", () => {
  it("s'applique à une base déjà migrée sans toucher aux comptes", () => {
    const dossier = join(process.cwd(), "prisma", "migrations");
    const noms = readdirSync(dossier, { withFileTypes: true })
      .filter((entree) => entree.isDirectory())
      .map((entree) => entree.name)
      .sort();
    const projet = noms.findIndex((nom) => nom.endsWith("_gestion_projet"));
    const base = new DatabaseSync(":memory:");
    const appliquer = (nom: string) =>
      base.exec(readFileSync(join(dossier, nom, "migration.sql"), "utf8"));

    noms.slice(0, projet).forEach(appliquer);
    base.exec(
      `INSERT INTO "CompteComite" ("id","email","nom","empreinteMotDePasse","sel","role","updatedAt")
       VALUES ('c1','ancien@example.test','Ancien Fictif','e','s','ADMINISTRATEUR',0)`,
    );
    appliquer(noms[projet]);
    expect(base.prepare(`SELECT * FROM "CompteComite"`).all()).toEqual([
      expect.objectContaining({
        id: "c1",
        nom: "Ancien Fictif",
        role: "ADMINISTRATEUR",
        actif: 1,
        tresorerie: 0,
        rappelsCourriel: 1,
      }),
    ]);
    base.close();
  });
});

describe("constantes", () => {
  const PAIRES = [
    ["RoleCommission", constantes.ROLES_COMMISSION, constantes.LIBELLES_ROLE_COMMISSION],
    ["PrioriteActivite", constantes.PRIORITES_ACTIVITE, constantes.LIBELLES_PRIORITE_ACTIVITE],
    ["StatutActivite", constantes.STATUTS_ACTIVITE, constantes.LIBELLES_STATUT_ACTIVITE],
    ["StatutJalon", constantes.STATUTS_JALON, constantes.LIBELLES_STATUT_JALON],
    ["PrecisionEcheance", constantes.PRECISIONS_ECHEANCE, constantes.LIBELLES_PRECISION_ECHEANCE],
    ["StatutCompteRendu", constantes.STATUTS_COMPTE_RENDU, constantes.LIBELLES_STATUT_COMPTE_RENDU],
    ["StatutDepense", constantes.STATUTS_DEPENSE, constantes.LIBELLES_STATUT_DEPENSE],
    ["TypeNotification", constantes.TYPES_NOTIFICATION, constantes.LIBELLES_TYPE_NOTIFICATION],
    ["TypeRappel", constantes.TYPES_RAPPEL, constantes.LIBELLES_TYPE_RAPPEL],
    ["StatutEnvoi", constantes.STATUTS_ENVOI, constantes.LIBELLES_STATUT_ENVOI],
  ] as const;

  it.each(PAIRES)("%s concorde avec Prisma", (nom, valeurs, libelles) => {
    expect([...valeurs]).toEqual(Object.values(enums[nom]));
    expect(Object.keys(libelles).sort()).toEqual([...valeurs].sort());
  });

  // Un nouvel enum sans constantes ni libellés fait échouer ce test.
  it("couvre, avec les inscriptions et les documents, tous les enums Prisma", () => {
    const listes = [constantesInscription, constantesDocuments].flatMap((module) =>
      Object.values(module).filter((valeur) => Array.isArray(valeur)),
    );
    expect(Object.keys(enums)).toHaveLength(PAIRES.length + listes.length);
  });
});

describe("dates", () => {
  const jour = (echeance: string) => ({ precision: "JOUR", echeance, periode: null }) as const;
  const mois = (echeance: string) => ({ precision: "MOIS", echeance, periode: null }) as const;
  const sansDate = { precision: "SANS_DATE", echeance: null, periode: "J+15" } as const;

  it("calcule sur des jours du calendrier", () => {
    expect(dates.aujourdhui(new Date("2027-03-01T23:59:59Z"))).toBe("2027-03-01");
    expect(dates.ajouterJours("2028-02-28", 2)).toBe("2028-03-01");
    expect(dates.ajouterJours("2027-01-01", -1)).toBe("2026-12-31");
    expect(dates.joursEntre("2027-02-25", "2027-03-04")).toBe(7);
    expect(dates.joursEntre("2027-03-04", "2027-02-25")).toBe(-7);
  });

  it("affiche une échéance sans inventer de quantième", () => {
    expect(dates.libelleEcheance(jour("2027-01-28"))).toBe("28 janvier 2027");
    expect(dates.libelleEcheance(jour("2027-08-01"))).toBe("1er août 2027");
    expect(dates.libelleEcheance(mois("2028-02"))).toBe("février 2028");
    expect(dates.libelleEcheance(sansDate)).toBe("J+15");
  });

  it("ne dit un mois passé qu'une fois terminé", () => {
    expect(dates.bornesEcheance(mois("2028-02"))).toEqual({
      debut: "2028-02-01",
      fin: "2028-02-29",
    });
    expect(dates.bornesEcheance(mois("2027-12"))?.fin).toBe("2027-12-31");
    expect(dates.echeancePassee(mois("2028-02"), "2028-02-29")).toBe(false);
    expect(dates.echeancePassee(mois("2028-02"), "2028-03-01")).toBe(true);
    expect(dates.echeancePassee(jour("2028-02-10"), "2028-02-10")).toBe(false);
    expect(dates.echeancePassee(jour("2028-02-10"), "2028-02-11")).toBe(true);
    expect(dates.echeancePassee(sansDate, "2040-01-01")).toBe(false);
  });

  it("retient un mois qui chevauche l'intervalle", () => {
    expect(dates.echeanceEntre(mois("2028-02"), "2028-02-10", "2028-02-20")).toBe(true);
    expect(dates.echeanceEntre(mois("2028-02"), "2028-03-01", "2028-03-31")).toBe(false);
    expect(dates.echeanceEntre(jour("2028-02-05"), "2028-02-10", "2028-02-20")).toBe(false);
    expect(dates.echeanceEntre(sansDate, "2020-01-01", "2040-01-01")).toBe(false);
  });

  it("trie par échéance, sans date en dernier", () => {
    const tries = [sansDate, mois("2028-02"), jour("2028-02-29"), jour("2027-01-28")]
      .sort(dates.comparerEcheances)
      .map(dates.libelleEcheance);
    expect(tries).toEqual(["28 janvier 2027", "29 février 2028", "février 2028", "J+15"]);
    expect(dates.comparerEcheances(sansDate, sansDate)).toBe(0);
  });
});

describe("validation", () => {
  const messages = (schema: z.ZodType, valeur: unknown) =>
    schema.safeParse(valeur).error?.issues.map(({ message }) => message);

  it("n'accepte que des dates qui existent", () => {
    expect(schemas.dateSchema.parse(" 2028-02-29 ")).toBe("2028-02-29");
    for (const valeur of ["2027-02-29", "29/02/2028", "2028-2-9", "1999-01-01", 20280229]) {
      expect(messages(schemas.dateSchema, valeur), String(valeur)).toHaveLength(1);
    }
    for (const valeur of ["", null, undefined]) {
      expect(messages(schemas.dateSchema, valeur)).toEqual([schemas.CHAMP_OBLIGATOIRE]);
    }
  });

  it("borne et lit les montants", () => {
    const lire = (valeur: unknown) => schemas.montantFcfaSchema.safeParse(valeur).data;
    expect(lire(1500)).toBe(1500);
    expect(lire(" 1500 ")).toBe(1500);
    expect(lire("1 500 000")).toBe(1_500_000);
    expect(lire("1\u202F500\u00A0000")).toBe(1_500_000);
    expect(lire(schemas.MONTANT_MAX_FCFA)).toBe(schemas.MONTANT_MAX_FCFA);
    for (const valeur of [
      0,
      -5,
      1.5,
      "1.500",
      "1,5",
      "15 00",
      "1e3",
      "abc",
      schemas.MONTANT_MAX_FCFA + 1,
      Infinity,
      true,
    ]) {
      expect(messages(schemas.montantFcfaSchema, valeur), String(valeur)).toEqual([
        "Saisissez un montant entier en FCFA, de 1 à 1 000 000 000, sans décimale.",
      ]);
    }
    expect(messages(schemas.montantFcfaSchema, "")).toEqual([schemas.CHAMP_OBLIGATOIRE]);
    expect(schemas.montantPrevuFcfaSchema.parse("0")).toBe(0);
  });

  it("borne les pourcentages", () => {
    expect(schemas.pourcentageSchema.parse("0")).toBe(0);
    expect(schemas.pourcentageSchema.parse(100)).toBe(100);
    for (const valeur of [-1, 101, 12.5, "12,5", "abc", ""]) {
      expect(messages(schemas.pourcentageSchema, valeur), String(valeur)).toHaveLength(1);
    }
  });

  it("donne les trois colonnes d'une échéance de jalon", () => {
    const lire = (valeur: unknown) => schemas.echeanceJalonSchema.safeParse(valeur).data;
    expect(lire({ precision: "JOUR", echeance: "2027-01-28", periode: "ignorée" })).toEqual({
      precision: "JOUR",
      echeance: "2027-01-28",
      periode: null,
    });
    expect(lire({ precision: "MOIS", echeance: "2028-02" })).toEqual({
      precision: "MOIS",
      echeance: "2028-02",
      periode: null,
    });
    expect(lire({ precision: "SANS_DATE", periode: "J+15" })).toEqual({
      precision: "SANS_DATE",
      echeance: null,
      periode: "J+15",
    });
    for (const valeur of [
      { precision: "MOIS", echeance: "2028-02-29" },
      { precision: "JOUR", echeance: "2028-02" },
      { precision: "SANS_DATE" },
      { precision: "ANNEE" },
      {},
    ]) {
      expect(lire(valeur)).toBeUndefined();
    }
  });

  it("vérifie commissions, intervalles, listes et étiquettes", () => {
    expect(schemas.commissionSchema.safeParse("transport").success).toBe(true);
    expect(messages(schemas.commissionSchema, "inconnue")).toEqual([
      "Choisissez une commission dans la liste.",
    ]);
    expect(messages(schemas.commissionSchema, undefined)).toEqual([schemas.CHAMP_OBLIGATOIRE]);
    expect(messages(schemas.intervalleSchema, { du: "2027-02-02", au: "2027-02-01" })).toEqual([
      "La date de fin doit suivre la date de début.",
    ]);
    expect(schemas.identifiantsSchema().parse(["a", "b", "a"])).toEqual(["a", "b"]);
    expect(schemas.identifiantsSchema().parse(undefined)).toEqual([]);
    expect(schemas.identifiantsSchema(1).safeParse(["a", "b"]).success).toBe(false);
    expect(schemas.identifiantsSchema().safeParse(["../a"]).success).toBe(false);
    expect(schemas.etiquettesSchema.parse([" Été ", "ete", "Presse"])).toEqual([
      { cle: "ete", libelle: "Été" },
      { cle: "presse", libelle: "Presse" },
    ]);
  });

  it("distingue un champ inchangé d'un champ effacé", () => {
    const schema = z.object({ echeance: schemas.effacable(schemas.dateSchema) });
    expect(schema.parse({})).toEqual({});
    expect(schema.parse({ echeance: "" })).toEqual({ echeance: null });
    expect(schema.parse({ echeance: null })).toEqual({ echeance: null });
    expect(schema.parse({ echeance: "2027-01-28" })).toEqual({ echeance: "2027-01-28" });
    expect(schema.safeParse({ echeance: "demain" }).success).toBe(false);
  });
});

describe("profil", () => {
  it("lit rôle, trésorerie et appartenances, sans donnée sensible", async () => {
    const { id } = await compte({
      nom: "Double Fictif",
      tresorerie: true,
      appartenances: [{ commission: "transport", role: "RESPONSABLE" }, { commission: "finances" }],
    });
    expect(await chargerProfil(id)).toEqual({
      id,
      nom: "Double Fictif",
      role: "MEMBRE",
      actif: true,
      tresorerie: true,
      appartenances: [
        { commission: "finances", role: "MEMBRE" },
        { commission: "transport", role: "RESPONSABLE" },
      ],
    });
    expect(await chargerProfil("inconnu")).toBeNull();
  });

  it("ne liste que les comptes actifs, y compris dans une transaction", async () => {
    const [a, b] = [await membre("transport", { nom: "B" }), await tresorier({ nom: "A" })];
    const parti = await compte({ actif: false });
    const tous = await db.$transaction((tx) => listerProfils({ client: tx }));
    expect(tous.map(({ id }) => id)).toEqual([b.id, a.id]);
    expect(await listerProfils({ ids: [a.id, parti.id] })).toHaveLength(1);
  });

  it("suit la session en cours", async () => {
    expect(await profilConnecte()).toBeNull();
    await expect(exigerProfil()).rejects.toThrow(AccesRefuseError);

    const { id } = await responsable("transport");
    await seConnecter({ id });
    expect(await exigerProfil()).toEqual(await profilDe({ id }));

    await db.appartenanceCommission.deleteMany({ where: { compteId: id } });
    expect((await profilConnecte())?.appartenances).toEqual([]);

    await db.compteComite.update({ where: { id }, data: { actif: false } });
    expect(await profilConnecte()).toBeNull();
    seDeconnecter();
    expect(await profilConnecte()).toBeNull();
  });
});

describe("enveloppe des actions", () => {
  const schema = z.object({ titre: schemas.titreSchema });
  const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };

  it("refuse sans session, avant toute validation", async () => {
    const service = vi.fn(async () => ({}));
    await expect(ecritureProjet(schema, { titre: "" }, service)).resolves.toEqual(REFUS);
    await expect(lectureProjet(schema, { titre: "Essai" }, service)).resolves.toEqual(REFUS);
    await expect(avecProfil(service)).resolves.toEqual(REFUS);
    expect(service).not.toHaveBeenCalled();
  });

  it("transmet les données validées et le profil", async () => {
    const { id } = await membre("transport");
    await seConnecter({ id });
    const service = async ({ titre }: { titre: string }, profil: { id: string }) => ({
      titre,
      auteur: profil.id,
    });
    const attendu = { ok: true, titre: "Essai", auteur: id };
    await expect(lectureProjet(schema, { titre: " Essai " }, service)).resolves.toEqual(attendu);
    expect(revalidatePath).not.toHaveBeenCalled();
    await expect(ecritureProjet(schema, { titre: "Essai" }, service)).resolves.toEqual(attendu);
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/admin", "layout");
    await expect(avecProfil(async (p) => ({ auteur: p.id }))).resolves.toEqual({
      ok: true,
      auteur: id,
    });
  });

  it("traduit chaque refus, sans rafraîchir", async () => {
    await seConnecter(await sansCommission());
    const agir = (service: () => Promise<object>) =>
      ecritureProjet(schema, { titre: "Essai" }, service);

    await expect(ecritureProjet(schema, { titre: "" }, async () => ({}))).resolves.toEqual({
      ok: false,
      erreurs: { titre: [schemas.CHAMP_OBLIGATOIRE] },
    });
    await expect(
      ecritureProjet(schemas.identifiantSchema, "../x", async () => ({}), "activiteId"),
    ).resolves.toMatchObject({ erreurs: { activiteId: expect.any(Array) } });
    await expect(
      agir(async () => {
        exiger(false);
        return {};
      }),
    ).resolves.toEqual({ ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } });
    await expect(
      agir(async () => {
        throw new ErreurMetier("Motif fictif.", "motif");
      }),
    ).resolves.toEqual({ ok: false, erreurs: { motif: ["Motif fictif."] } });

    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      agir(async () => {
        throw new Error("détail interne");
      }),
    ).resolves.toEqual({ ok: false, erreurs: { _global: [ERREUR_INATTENDUE] } });
    expect(JSON.stringify(journal.mock.calls)).not.toContain("détail interne");
    journal.mockRestore();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("notifier", () => {
  async function scene() {
    const [auteur, a, b] = [
      await responsable("transport", { nom: "Auteur Fictif" }),
      await membre("transport"),
      await membre("transport"),
    ];
    return { auteur, a, b, act: await activite({ auteurId: auteur.id, titre: "Navettes" }) };
  }

  it("écarte l'acteur, les doublons, les absents et les comptes désactivés", async () => {
    const { auteur, a, act } = await scene();
    const parti = await compte({ actif: false });
    const prevenus = await notifier(
      { type: "ACTIVITE_ATTRIBUEE", activite: act },
      { destinataires: [a.id, a.id, null, undefined, auteur.id, parti.id], acteurId: auteur.id },
    );
    expect(prevenus).toEqual([a.id]);
    expect(await db.notification.findMany()).toEqual([
      expect.objectContaining({
        compteId: a.id,
        type: "ACTIVITE_ATTRIBUEE",
        texte: "L'activité « Navettes » vous est attribuée.",
        activiteId: act.id,
        lueLe: null,
      }),
    ]);
  });

  it("n'annonce de nouveau une attribution qu'après lecture", async () => {
    const { a, act } = await scene();
    const annoncer = () =>
      notifier({ type: "ACTIVITE_ATTRIBUEE", activite: act }, { destinataires: [a.id] });
    expect(await annoncer()).toEqual([a.id]);
    expect(await annoncer()).toEqual([]);
    await db.notification.updateMany({ data: { lueLe: new Date() } });
    expect(await annoncer()).toEqual([a.id]);
  });

  it("n'annonce qu'une fois un retard, même lu, sauf nouvelle échéance", async () => {
    const { a, act } = await scene();
    const annoncer = (echeance: string) =>
      notifier(
        { type: "ACTIVITE_EN_RETARD", activite: { ...act, echeance } },
        { destinataires: [a.id] },
      );
    expect(await annoncer("2027-03-01")).toEqual([a.id]);
    await db.notification.updateMany({ data: { lueLe: new Date() } });
    expect(await annoncer("2027-03-01")).toEqual([]);
    expect(await annoncer("2027-04-01")).toEqual([a.id]);
  });

  it("ne double rien quand deux appels partent ensemble", async () => {
    const { a, b, act } = await scene();
    const evenement = {
      type: "ECHEANCE_PROCHE",
      activite: { ...act, echeance: "2027-03-01" },
      rappel: "DEMAIN",
    } as const;
    const options = { destinataires: [a.id, b.id] };
    const resultats = await Promise.all([notifier(evenement, options), notifier(evenement, options)]);
    expect(resultats.flat().sort()).toEqual([a.id, b.id].sort());
    expect(await notifier({ ...evenement, rappel: "SEPT_JOURS" }, options)).toHaveLength(2);
  });

  it("disparaît avec la transaction annulée", async () => {
    const { a, act } = await scene();
    await expect(
      db.$transaction(async (tx) => {
        await notifier(
          { type: "ACTIVITE_ATTRIBUEE", activite: act },
          { destinataires: [a.id] },
          tx,
        );
        throw new Error("annulation");
      }),
    ).rejects.toThrow("annulation");
    expect(await db.notification.count()).toBe(0);
  });

  it("vise l'objet concerné, sans montant ni libellé de dépense", async () => {
    const { auteur, a, act } = await scene();
    const caisse = await tresorier();
    const ligne = await ligneBudget({ auteurId: caisse.id });
    const due = await depense({
      ligneId: ligne.id,
      saisieParId: auteur.id,
      montantFcfa: 987654,
      libelle: "Libellé confidentiel fictif",
    });
    const ecrit = await commentaire({ activiteId: act.id, auteurId: auteur.id });
    const reunion = await compteRendu({ auteurId: auteur.id, commission: "transport" });

    await notifier(
      { type: "DEPENSE_A_VALIDER", depense: due, commission: "transport" },
      { destinataires: [caisse.id] },
    );
    await notifier(
      { type: "MENTION", commentaire: ecrit, activite: act, auteurNom: auteur.nom },
      { destinataires: [a.id] },
    );
    await notifier(
      { type: "DECISION_REUNION", compteRendu: reunion },
      { destinataires: [a.id] },
    );
    const notifications = await db.notification.findMany();
    const texte = (type: string) => notifications.find((n) => n.type === type)?.texte;
    expect(texte("DEPENSE_A_VALIDER")).toBe(
      "Une dépense de la commission Transport attend votre validation.",
    );
    expect(texte("MENTION")).toBe(
      "Auteur Fictif vous a mentionné dans un commentaire de l'activité « Navettes ».",
    );
    expect(texte("DECISION_REUNION")).toBe(
      "Le compte rendu « Réunion fictive » du 10 mars 2027 est validé : consultez les décisions prises.",
    );
    expect(notifications.map((n) => [n.depenseId, n.commentaireId, n.compteRenduId])).toEqual(
      expect.arrayContaining([
        [due.id, null, null],
        [null, ecrit.id, null],
        [null, null, reunion.id],
      ]),
    );
  });
});

describe("modèle", () => {
  it("garde l'historique et les comptes : aucune suppression en cascade", async () => {
    const auteur = await responsable("transport");
    const { id } = await activite({ auteurId: auteur.id });
    await db.historiqueActivite.create({
      data: { activiteId: id, auteurId: auteur.id, champ: "creation" },
    });
    await expect(db.activite.delete({ where: { id } })).rejects.toMatchObject({ code: "P2003" });
    await expect(db.compteComite.delete({ where: { id: auteur.id } })).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("n'accepte qu'un jalon par origine et qu'une ligne par libellé", async () => {
    await jalon({ origine: "essai" });
    await expect(jalon({ origine: "essai" })).rejects.toMatchObject({ code: "P2002" });
    await jalon();
    await jalon();
    const auteurId = (await administrateur()).id;
    await ligneBudget({ auteurId, libelle: "Même ligne" });
    await expect(ligneBudget({ auteurId, libelle: "Même ligne" })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("refuse de supprimer une ligne de budget qui a des dépenses", async () => {
    const { id } = await administrateur();
    const ligne = await ligneBudget({ auteurId: id });
    await depense({ ligneId: ligne.id, saisieParId: id });
    await expect(db.ligneBudget.delete({ where: { id: ligne.id } })).rejects.toMatchObject({
      code: "P2003",
    });
  });
});
