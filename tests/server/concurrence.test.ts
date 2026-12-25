import { compteComite, dossier, FICHIER_BASE_TEST, viderBase } from "./helpers/base";

import { DatabaseSync } from "node:sqlite";
import { setTimeout as attendre } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { enregistrerDossier } from "@/server/inscriptions/creation";
import { journaliser } from "@/server/journal";

const ANNULATION = new Error("annulation voulue");
/** Assez long pour qu'une requête non retenue par le verrou se soit exécutée. */
const DELAI_MS = 50;

const entree = (cible: string) => ({ acteur: "essai", action: "ESSAI", cible });
const cibles = async () =>
  (await db.journalAudit.findMany({ orderBy: { cible: "asc" } })).map((l) => l.cible);

/** Ouvre une transaction, lance `dehors` par ailleurs, puis annule la transaction. */
async function pendantUneTransactionAnnulee<T>(dehors: () => Promise<T>): Promise<T> {
  let ouverte!: () => void;
  const ouverture = new Promise<void>((resolve) => (ouverte = resolve));
  const transaction = db.$transaction(async (tx) => {
    await journaliser(entree("dedans"), tx);
    ouverte();
    await attendre(DELAI_MS);
    throw ANNULATION;
  });
  const [resultat, annulee] = await Promise.allSettled([ouverture.then(dehors), transaction]);
  expect(annulee).toMatchObject({ status: "rejected", reason: ANNULATION });
  if (resultat.status === "rejected") throw resultat.reason;
  return resultat.value;
}

beforeEach(viderBase);

describe("requête lancée pendant la transaction d'une autre requête", () => {
  it("conserve une écriture simple quand la transaction est annulée", async () => {
    await pendantUneTransactionAnnulee(() => journaliser(entree("dehors")));
    expect(await cibles()).toEqual(["dehors"]);
  });

  it("conserve une écriture SQL directe", async () => {
    const { id } = await compteComite();
    await pendantUneTransactionAnnulee(
      () => db.$executeRaw`UPDATE CompteComite SET nom = 'Nouveau' WHERE id = ${id}`,
    );
    expect(await db.compteComite.findUnique({ where: { id } })).toMatchObject({ nom: "Nouveau" });
  });

  it("conserve une inscription, une écriture groupée et une transaction interactive", async () => {
    const { type, payeur, participants } = dossier();
    await pendantUneTransactionAnnulee(() =>
      Promise.all([
        enregistrerDossier({
          type,
          payeur,
          participants: participants.map((p) => ({ ...p, telephone: "+2250700000001" })),
        } as Parameters<typeof enregistrerDossier>[0]),
        db.$transaction([
          db.journalAudit.create({ data: entree("groupe-1") }),
          db.journalAudit.create({ data: entree("groupe-2") }),
        ]),
        db.$transaction((tx) => journaliser(entree("interactive"), tx)),
      ]),
    );
    expect(await db.participant.count()).toBe(1);
    expect(await cibles()).toEqual(["groupe-1", "groupe-2", "interactive"]);
  });

  it("ne lit jamais de données non validées", async () => {
    expect(await pendantUneTransactionAnnulee(cibles)).toEqual([]);
  });

  it("conserve chaque écriture sous forte concurrence", async () => {
    const numeros = Array.from({ length: 40 }, (_, i) => i);
    await Promise.allSettled(
      numeros.flatMap((i) => [
        attendre(i).then(() => journaliser(entree(`dehors-${i}`))),
        db.$transaction(
          async (tx) => {
            await journaliser(entree(`dedans-${i}`), tx);
            await attendre(1);
            if (i % 2) throw ANNULATION;
          },
          { maxWait: 10_000 },
        ),
      ]),
    );
    const attendues = numeros.flatMap((i) => [
      `dehors-${i}`,
      ...(i % 2 ? [] : [`dedans-${i}`]),
    ]);
    expect(await cibles()).toEqual(attendues.sort());
  });
});

describe("absence d'interblocage", () => {
  it.each([
    ["une écriture", () => journaliser(entree("dehors"))],
    ["une lecture", () => db.journalAudit.findUnique({ where: { id: "x" } })],
    ["une transaction", () => db.$transaction((tx) => journaliser(entree("dehors"), tx))],
  ])("refuse aussitôt %s par `db` dans une transaction", async (_nom, appel) => {
    const debut = Date.now();
    await expect(
      db.$transaction(async (tx) => {
        await journaliser(entree("dedans"), tx);
        await appel();
      }),
    ).rejects.toThrow(/utilisez `tx`/);
    expect(Date.now() - debut).toBeLessThan(1_000);
    expect(await cibles()).toEqual([]);
  });

  // Prisma exécute ensemble les `findUnique` lancés au même instant.
  it("ne confond pas les lectures simultanées de `tx` et d'une autre requête", async () => {
    const { id } = await compteComite();
    let lire!: () => void;
    const signal = new Promise<void>((resolve) => (lire = resolve));
    const dedans = db.$transaction(async (tx) => {
      lire();
      return tx.compteComite.findUnique({ where: { id } });
    });
    const dehors = signal.then(() => db.compteComite.findUnique({ where: { id } }));
    for (const compte of await Promise.all([dedans, dehors])) expect(compte?.id).toBe(id);
  });

  it("accepte `db` pour un travail qui se poursuit après la transaction", async () => {
    let suite!: Promise<void>;
    await db.$transaction(async (tx) => {
      await journaliser(entree("dedans"), tx);
      suite = attendre(DELAI_MS).then(() => journaliser(entree("suite")));
    });
    await suite;
    expect(await cibles()).toEqual(["dedans", "suite"]);
  });

  it("accepte une transaction imbriquée ouverte par `tx`", async () => {
    await db.$transaction(async (tx) => {
      await journaliser(entree("dedans"), tx);
      await tx
        .$transaction(async (interne) => {
          await journaliser(entree("interne"), interne);
          throw ANNULATION;
        })
        .catch(() => {});
      await expect(journaliser(entree("dehors"))).rejects.toThrow(/utilisez `tx`/);
    });
    expect(await cibles()).toEqual(["dedans"]);
  });

  it("rend la base après l'expiration d'une transaction", async () => {
    const expiree = db.$transaction(
      async (tx) => {
        await journaliser(entree("dedans"), tx);
        await attendre(200);
        await journaliser(entree("trop tard"), tx);
      },
      { timeout: 50 },
    );
    await expect(expiree).rejects.toThrow();
    await journaliser(entree("dehors"));
    expect(await cibles()).toEqual(["dehors"]);
  });

  it("rend la base quand une transaction renonce à attendre son tour", async () => {
    const longue = db.$transaction(() => attendre(200));
    await attendre(10);
    await expect(
      db.$transaction((tx) => journaliser(entree("dedans"), tx), { maxWait: 20 }),
    ).rejects.toThrow();
    await longue;
    await journaliser(entree("dehors"));
    expect(await cibles()).toEqual(["dehors"]);
  });
});

describe("validation refusée par SQLite", () => {
  it("annule réellement la transaction et rend la base", async () => {
    await db.$queryRawUnsafe("PRAGMA busy_timeout = 20");
    const lecteur = new DatabaseSync(FICHIER_BASE_TEST);
    try {
      // Un autre programme lit la base : COMMIT échoue (SQLITE_BUSY).
      lecteur.exec("BEGIN");
      lecteur.prepare("SELECT count(*) FROM JournalAudit").get();
      await expect(
        db.$transaction((tx) => journaliser(entree("dedans"), tx)),
      ).rejects.toThrow();
      lecteur.exec("COMMIT");

      await journaliser(entree("dehors"));
      await db.$transaction((tx) => journaliser(entree("ensuite"), tx));
      // Vu par une autre connexion : réellement validé.
      const lignes = lecteur.prepare("SELECT cible FROM JournalAudit ORDER BY cible").all();
      expect(lignes.map((l) => l.cible)).toEqual(["dehors", "ensuite"]);
    } finally {
      lecteur.close();
      await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000");
    }
  });
});

describe("client partagé", () => {
  const partage = globalThis as { prisma?: unknown };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    partage.prisma = db;
  });

  // Deux clients dans un même processus auraient chacun leur connexion et leur verrou.
  it.each(["development", "production"])(
    "reste unique quand le module est évalué plusieurs fois (%s)",
    async (environnement) => {
      vi.stubEnv("NODE_ENV", environnement);
      delete partage.prisma;
      vi.resetModules();
      const { db: premier } = await import("@/server/db");
      vi.resetModules();
      const { db: second } = await import("@/server/db");
      expect(premier).not.toBe(db);
      expect(second).toBe(premier);
    },
  );
});
