import { administrateur, compte, seConnecter, viderCommunication } from "./helpers";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerCampagne } from "@/server/communication/actions/campagnes";
import {
  lancerCampagne,
  produireLienWhatsApp,
  reprendreEchecsCampagne,
} from "@/server/communication/actions/envois";
import { traiterFile } from "@/server/communication/file";
import { definirWhatsApp } from "@/server/communication/whatsapp";
import { definirMailer } from "@/server/courriels";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const envoyer = vi.fn<(c: { a: string }) => Promise<void>>();

beforeEach(async () => {
  await viderCommunication();
  envoyer.mockReset().mockResolvedValue(undefined);
  definirMailer({ envoyer });
  definirWhatsApp(null);
  vi.stubEnv("APP_URL", "https://site.example.test");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  definirWhatsApp(undefined);
});

/** `n` dossiers impayés d'une personne. */
async function dossiers(n: number) {
  for (let i = 1; i <= n; i += 1) {
    const contact = {
      email: `payeur-${i}@example.test`,
      telephone: `+225070000000${i}`,
    };
    await db.dossierInscription.create({
      data: {
        reference: `REF-${i}`,
        type: "INDIVIDUELLE",
        payeurNom: "Fictif",
        payeurPrenoms: `Payeur ${i}`,
        payeurEmail: contact.email,
        payeurTelephone: contact.telephone,
        montantTotalFcfa: 70000,
      },
    });
  }
}

const statuer = (reference: string, statut: "PAYE" | "PAIEMENT_A_VERIFIER") =>
  db.dossierInscription.update({ where: { reference }, data: { statut } });

async function lancer(surcharges: Record<string, unknown> = {}, lot = "1") {
  vi.stubEnv("COMMUNICATION_TAILLE_LOT", lot);
  await seConnecter(await administrateur());
  const campagne = await creerCampagne({
    nom: "Rappel fictif",
    canal: "EMAIL",
    categorie: "PRATIQUE",
    objet: "Paiement",
    corps: "Reste dû : {{montantDu}}.",
    cible: { type: "INSCRITS", destinataires: "PAYEURS" },
    ...surcharges,
  });
  if (!campagne.ok) throw new Error(JSON.stringify(campagne.erreurs));
  await expect(lancerCampagne({ campagneId: campagne.id })).resolves.toMatchObject({ ok: true });
  return campagne.id;
}

const lignesDe = (campagneId: string) =>
  db.destinataireCampagne.findMany({ where: { campagneId }, orderBy: { cle: "asc" } });
const statutDe = async (id: string) =>
  (await db.campagne.findUniqueOrThrow({ where: { id } })).statut;
const ECARTEE = { statut: "ECARTE", motifEcart: "DONNEE_MANQUANTE" };

/** La référence de la ligne qui attend encore. */
async function enAttente(campagneId: string) {
  const ligne = (await lignesDe(campagneId)).find((l) => l.statut === "EN_ATTENTE")!;
  return (ligne.variables as { reference: string }).reference;
}

describe("rappel de paiement revérifié avant l'envoi", () => {
  it.each(["PAYE", "PAIEMENT_A_VERIFIER"] as const)(
    "n'envoie pas à un dossier passé à %s après le lancement",
    async (statut) => {
      await dossiers(2);
      const id = await lancer();
      await statuer(await enAttente(id), statut);
      await expect(traiterFile()).resolves.toMatchObject({ ecartes: 1, envoyes: 0 });
      expect(envoyer).toHaveBeenCalledOnce();
      expect(await lignesDe(id)).toContainEqual(expect.objectContaining(ECARTEE));
      expect(await statutDe(id)).toBe("TERMINEE");
    },
  );

  it("revérifie le statut d'un club", async () => {
    for (let i = 1; i <= 2; i += 1) {
      await db.inscriptionClub.create({
        data: {
          reference: `CLUB-${i}`,
          nomClub: `Club ${i}`,
          ville: "Daloa",
          contactNom: "Fictif",
          contactPrenoms: "Contact",
          contactFonction: "Président",
          contactEmail: `club-${i}@example.test`,
          contactTelephone: `+225050000000${i}`,
          montantFcfa: 50000,
        },
      });
    }
    const id = await lancer({ cible: { type: "CLUBS" } });
    await db.inscriptionClub.update({
      where: { reference: await enAttente(id) },
      data: { statut: "PAYE" },
    });
    await expect(traiterFile()).resolves.toMatchObject({ ecartes: 1 });
    expect(envoyer).toHaveBeenCalledOnce();
  });

  it("n'envoie pas à la reprise d'un échec après paiement", async () => {
    await dossiers(1);
    envoyer.mockRejectedValueOnce(Object.assign(new Error("refus fictif"), { responseCode: 550 }));
    const id = await lancer();
    await statuer("REF-1", "PAYE");
    await expect(reprendreEchecsCampagne({ campagneId: id })).resolves.toMatchObject({
      repris: 1,
    });
    await expect(traiterFile()).resolves.toMatchObject({ ecartes: 1 });
    expect(envoyer).toHaveBeenCalledOnce();
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("n'envoie pas par l'API WhatsApp à un dossier payé", async () => {
    const envoyerModele = vi.fn().mockResolvedValue({});
    definirWhatsApp({ envoyerModele });
    await dossiers(2);
    const id = await lancer({
      canal: "WHATSAPP",
      modeWhatsApp: "API",
      modeleMetaNom: "rappel_fictif",
      modeleMetaLangue: "fr",
    });
    await statuer(await enAttente(id), "PAYE");
    await expect(traiterFile()).resolves.toMatchObject({ ecartes: 1 });
    expect(envoyerModele).toHaveBeenCalledOnce();
  });

  it("refuse le lien WhatsApp d'un dossier payé, sans donnée personnelle", async () => {
    await dossiers(1);
    const id = await lancer({ canal: "WHATSAPP", modeWhatsApp: "LIEN" });
    const [ligne] = await lignesDe(id);
    await statuer("REF-1", "PAYE");
    const refus = await produireLienWhatsApp(ligne.id);
    expect(refus).toEqual({
      ok: false,
      erreurs: {
        _global: [
          "Le paiement de cette inscription n’est plus en attente\u00A0: ce message ne doit pas partir.",
        ],
      },
    });
    expect((await lignesDe(id))[0]).toMatchObject(ECARTEE);
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("envoie à un payé un message sans montant", async () => {
    await dossiers(2);
    const id = await lancer({ corps: "Bonjour {{prenom}}." });
    await statuer(await enAttente(id), "PAYE");
    await expect(traiterFile()).resolves.toMatchObject({ envoyes: 1, ecartes: 0 });
    expect(envoyer).toHaveBeenCalledTimes(2);
  });
});

describe("premier lot traité au lancement", () => {
  it("ne prend plus de ligne après dix secondes, la file envoie le reste", async () => {
    for (let i = 0; i < 3; i += 1) await compte();
    let ecoule = 0;
    const maintenant = Date.now.bind(Date);
    vi.spyOn(Date, "now").mockImplementation(() => maintenant() + ecoule);
    // Transport lent simulé : six secondes par message.
    envoyer.mockImplementation(async () => {
      ecoule += 6_000;
    });
    const id = await lancer({ corps: "Bonjour.", cible: { type: "COMITE", selection: "TOUS" } }, "20");
    expect(envoyer).toHaveBeenCalledTimes(2);
    expect(await statutDe(id)).toBe("EN_COURS");
    await expect(traiterFile()).resolves.toMatchObject({ envoyes: 2 });
    expect(await statutDe(id)).toBe("TERMINEE");
  });
});
