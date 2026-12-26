import { club, dossier, viderBase } from "./helpers/base";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import { CLE_IDEMPOTENCE_REFUSEE } from "@/server/inscriptions/creation";
import { CLE_IDEMPOTENCE_INVALIDE } from "@/server/validation/inscription";

const CLE = "cle-fictive-0000-0001";
let courriels: Courriel[] = [];

beforeEach(async () => {
  await viderBase();
  courriels = [];
  definirMailer({ envoyer: async (c) => void courriels.push(c) });
});
afterAll(() => definirMailer(mailerConsole));

const autrePayeur = {
  nom: "Essai",
  prenoms: "Autre Fictif",
  email: "autre@example.test",
  telephone: "0700000009",
};

const cas = [
  {
    nom: "creerDossier",
    creer: creerDossier,
    saisie: dossier,
    autreEmail: { payeur: autrePayeur },
    compter: () => db.dossierInscription.count(),
  },
  {
    nom: "creerInscriptionClub",
    creer: creerInscriptionClub,
    saisie: club,
    autreEmail: { contact: { ...autrePayeur, fonction: "Secrétaire" } },
    compter: () => db.inscriptionClub.count(),
  },
];

describe.each(cas)("idempotence de $nom", ({ creer, saisie, autreEmail, compter }) => {
  const envoyer = (surcharges: Record<string, unknown> = {}) =>
    creer(saisie({ cleIdempotence: CLE, ...surcharges }));

  it("renvoie le premier résultat sans rien créer ni renvoyer de courriel", async () => {
    const premier = await envoyer();
    expect(premier.ok).toBe(true);
    const participants = await db.participant.count();

    await expect(envoyer()).resolves.toEqual(premier);
    expect(await compter()).toBe(1);
    expect(await db.participant.count()).toBe(participants);
    expect(courriels).toHaveLength(1);
  });

  it("tient face à des envois simultanés", async () => {
    const resultats = await Promise.all(Array.from({ length: 5 }, () => envoyer()));
    expect(resultats[0].ok).toBe(true);
    for (const resultat of resultats) expect(resultat).toEqual(resultats[0]);
    expect(await compter()).toBe(1);
    expect(courriels).toHaveLength(1);
  });

  it("ne révèle rien quand l'adresse diffère", async () => {
    await envoyer();
    await expect(envoyer(autreEmail)).resolves.toEqual({
      ok: false,
      erreurs: { _global: [CLE_IDEMPOTENCE_REFUSEE] },
    });
    expect(await compter()).toBe(1);
    expect(courriels).toHaveLength(1);
  });

  it("crée à chaque envoi sans clé, ou avec une clé vide", async () => {
    for (const cleIdempotence of [undefined, undefined, "", ""]) {
      expect((await envoyer({ cleIdempotence })).ok).toBe(true);
    }
    expect(await compter()).toBe(4);
    expect(courriels).toHaveLength(4);
  });

  it.each(["trop-courte", "x".repeat(65), "avec des espaces interdits", 1234567890123456])(
    "refuse la clé %s",
    async (cleIdempotence) => {
      await expect(envoyer({ cleIdempotence })).resolves.toEqual({
        ok: false,
        erreurs: { cleIdempotence: [CLE_IDEMPOTENCE_INVALIDE] },
      });
      expect(await compter()).toBe(0);
    },
  );
});
