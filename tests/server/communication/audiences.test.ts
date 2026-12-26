import {
  administrateur,
  compte,
  habilite,
  membre,
  responsable,
  seConnecter,
  viderCommunication,
} from "./helpers";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { formatFCFA } from "@/lib/format";
import { apercuAudience, apercuMessage } from "@/server/communication/actions/audiences";
import { creerCampagne } from "@/server/communication/actions/campagnes";
import { seDesabonner } from "@/server/communication/actions/desabonnement";
import { lancerCampagne, produireLienWhatsApp } from "@/server/communication/actions/envois";
import { calculerAudience } from "@/server/communication/audiences";
import { LIEN_DESABONNEMENT_FACTICE } from "@/server/communication/audiences/apercus";
import { cibleAudienceSchema } from "@/server/communication/validation/audiences";
import { definirMailer, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  await viderCommunication();
  vi.stubEnv("APP_URL", "https://site.example.test/");
});
afterEach(() => vi.unstubAllEnvs());

let numero = 0;

type Participant = Partial<Prisma.ParticipantCreateWithoutDossierInput>;

function participant(surcharges: Participant = {}): Prisma.ParticipantCreateWithoutDossierInput {
  numero += 1;
  return {
    nom: "Fictif",
    prenoms: `Participant ${numero}`,
    email: `participant-${numero}@example.test`,
    telephone: `+22507000${String(numero).padStart(5, "0")}`,
    qualite: "ROTARIEN",
    club: "Club Fictif",
    formule: "PACK_GALA",
    tarifFcfa: 1000,
    tailleTshirt: "L",
    jourArrivee: "VENDREDI",
    modeTransport: "CAR_DE_CLUB",
    hebergement: "NON_DECIDE",
    ...surcharges,
  };
}

async function dossier({
  participants = [participant()],
  ...surcharges
}: Partial<Omit<Prisma.DossierInscriptionCreateInput, "participants">> & {
  participants?: Prisma.ParticipantCreateWithoutDossierInput[];
} = {}) {
  numero += 1;
  return db.dossierInscription.create({
    data: {
      reference: `REF-${numero}`,
      type: participants.length > 1 ? "GROUPE" : "INDIVIDUELLE",
      payeurNom: "Fictif",
      payeurPrenoms: `Payeur ${numero}`,
      payeurEmail: `payeur-${numero}@example.test`,
      payeurTelephone: `+22505000${String(numero).padStart(5, "0")}`,
      montantTotalFcfa: 70000,
      ...surcharges,
      participants: { create: participants },
    },
    include: { participants: true },
  });
}

const cible = (entree: object) => cibleAudienceSchema.parse(entree);
const inscrits = (filtres: object = {}) => cible({ type: "INSCRITS", ...filtres });
const PRATIQUE = { canal: "EMAIL", categorie: "PRATIQUE" } as const;
const INFORMATION = { canal: "EMAIL", categorie: "INFORMATION" } as const;
const WHATSAPP = { canal: "WHATSAPP", categorie: "PRATIQUE" } as const;

const cles = async (filtres: object, options: typeof PRATIQUE | typeof WHATSAPP = PRATIQUE) =>
  (await calculerAudience(inscrits(filtres), options)).destinataires.map((d) => d.cle).sort();

const desabonner = (email: string) =>
  db.contactCommunication.create({ data: { email, desabonneLe: new Date() } });

describe("filtres des inscrits", () => {
  it.each([
    [{ formules: ["SIMPLE"] }, { formule: "SIMPLE" }],
    [{ qualites: ["INVITE"] }, { qualite: "INVITE" }],
    [{ club: "éloigne" }, { club: "Club Fictif Éloigné" }],
    [{ joursArrivee: ["SAMEDI"] }, { jourArrivee: "SAMEDI" }],
    [{ hebergements: ["AUTRE_HOTEL"] }, { hebergement: "AUTRE_HOTEL" }],
    [{ besoinNavette: true }, { besoinNavette: true }],
    [{ sortieAgroforesterie: true }, { sortieAgroforesterie: true }],
    [{ apresMidiBogats: true }, { apresMidiBogats: true }],
  ] as [object, Participant][])("%j retient le participant et son payeur", async (filtre, trait) => {
    const voulu = await dossier({ participants: [participant(trait)] });
    await dossier();
    expect(await cles(filtre)).toEqual(
      [voulu.payeurEmail, voulu.participants[0].email].sort(),
    );
  });

  it("statut, type de dossier et choix payeurs ou participants", async () => {
    const attente = await dossier();
    const paye = await dossier({ statut: "PAYE" });
    const annule = await dossier({ statut: "ANNULE" });
    const groupe = await dossier({ participants: [participant(), participant()] });
    expect(await cles({ destinataires: "PAYEURS" })).toEqual(
      [attente, paye, groupe].map((d) => d.payeurEmail).sort(),
    );
    expect(await cles({ destinataires: "PAYEURS", statuts: ["ANNULE"] })).toEqual([
      annule.payeurEmail,
    ]);
    expect(await cles({ destinataires: "PARTICIPANTS", typeDossier: "GROUPE" })).toEqual(
      groupe.participants.map((p) => p.email).sort(),
    );
  });
});

describe("variables", () => {
  it("payeur et participant : un seul destinataire aux variables fusionnées", async () => {
    // Mêmes nom, adresse et numéro, à la casse, aux accents et aux espaces près.
    const d = await dossier({
      payeurPrenoms: "Personne  Zoé",
      payeurEmail: "Meme@example.test ",
      payeurTelephone: "07 00 00 77 77",
      participants: [
        participant({
          nom: "FICTIF",
          prenoms: "personne zoe",
          email: "meme@example.test",
          telephone: "+2250700007777",
        }),
      ],
    });
    const { destinataires, ecartes } = await calculerAudience(inscrits(), PRATIQUE);
    expect(ecartes).toEqual([]);
    expect(destinataires).toHaveLength(1);
    expect(destinataires[0].variables).toMatchObject({
      reference: d.reference,
      montantDu: formatFCFA(70000),
      formule: expect.any(String),
      club: "Club Fictif",
      statutPaiement: "En attente de paiement",
      lienSuivi: "https://site.example.test/inscription/suivi",
    });
  });

  it("un participant d'un groupe ne voit pas le total ; un payé n'a pas de montant dû", async () => {
    const groupe = await dossier({ participants: [participant(), participant()] });
    await dossier({ statut: "PAYE" });
    const { destinataires } = await calculerAudience(inscrits(), PRATIQUE);
    const de = (cle: string) => destinataires.find((d) => d.cle === cle)?.variables;
    expect(de(groupe.participants[0].email)?.montantDu).toBeNull();
    expect(de(groupe.payeurEmail)).toMatchObject({
      montantDu: formatFCFA(70000),
      formule: null,
      club: null,
    });
    expect(destinataires.filter((d) => d.variables.montantDu !== null)).toHaveLength(1);
  });

  it.each(["PAYE", "PAIEMENT_A_VERIFIER", "ANNULE"] as const)(
    "%s : aucun montant dû, et un rappel écarte la personne (dossiers et clubs)",
    async (statut) => {
      await dossier({ statut });
      await db.inscriptionClub.create({
        data: {
          reference: "CLUB-STATUT",
          nomClub: "Club Fictif",
          ville: "Ville Fictive",
          contactNom: "Fictif",
          contactPrenoms: "Contact",
          contactFonction: "Secrétaire",
          contactEmail: "club-statut@example.test",
          contactTelephone: "+2250700000003",
          montantFcfa: 1000,
          statut,
        },
      });
      await seConnecter(await habilite());
      for (const type of ["INSCRITS", "CLUBS"] as const) {
        const filtre = { type, statuts: [statut] };
        const { destinataires } = await calculerAudience(cible(filtre), PRATIQUE);
        expect(destinataires.length).toBeGreaterThan(0);
        expect(destinataires.map((d) => d.variables.montantDu)).toEqual(
          destinataires.map(() => null),
        );
        await expect(
          apercuAudience({
            cible: filtre,
            canal: "EMAIL",
            categorie: "PRATIQUE",
            objet: "Rappel fictif",
            corps: "À régler : {{montantDu}}",
          }),
        ).resolves.toMatchObject({
          ok: true,
          nombreDestinataires: 0,
          ecartesParMotif: { DONNEE_MANQUANTE: destinataires.length },
        });
      }
    },
  );

  it("sans APP_URL, pas de lien de suivi", async () => {
    vi.stubEnv("APP_URL", "");
    await dossier();
    const { destinataires } = await calculerAudience(inscrits(), PRATIQUE);
    expect(destinataires[0].variables.lienSuivi).toBeNull();
  });
});

describe("dédoublonnage et contacts", () => {
  it("e-mail : le dossier non payé est préféré", async () => {
    await dossier({ statut: "PAYE", payeurEmail: "double@example.test" });
    const attente = await dossier({ payeurEmail: "Double@Example.test " });
    const { destinataires, ecartes } = await calculerAudience(
      inscrits({ destinataires: "PAYEURS" }),
      PRATIQUE,
    );
    expect(destinataires).toHaveLength(1);
    expect(destinataires[0]).toMatchObject({
      cle: "double@example.test",
      variables: { reference: attente.reference },
    });
    expect(ecartes).toMatchObject([{ motif: "DOUBLON" }]);
    expect(ecartes[0].cle).toMatch(/^payeur:/);
  });

  it("e-mail : l'attente de paiement l'emporte sur un paiement déclaré plus ancien", async () => {
    await dossier({ statut: "PAIEMENT_A_VERIFIER", payeurEmail: "double@example.test" });
    const attente = await dossier({ payeurEmail: "double@example.test" });
    const { destinataires } = await calculerAudience(
      inscrits({ destinataires: "PAYEURS" }),
      PRATIQUE,
    );
    expect(destinataires).toMatchObject([
      { variables: { reference: attente.reference, montantDu: formatFCFA(70000) } },
    ]);
  });

  it("téléphone : normalisé, manquant et invalide", async () => {
    await dossier({ payeurTelephone: "07 00 00 99 99" });
    await dossier({ payeurTelephone: "+2250700009999" });
    await dossier({ payeurTelephone: "" });
    await dossier({ payeurTelephone: "12" });
    const { destinataires, ecartes } = await calculerAudience(
      inscrits({ destinataires: "PAYEURS" }),
      WHATSAPP,
    );
    expect(destinataires.map((d) => d.cle)).toEqual(["+2250700009999"]);
    expect(ecartes.map((e) => e.motif).sort()).toEqual([
      "CONTACT_INVALIDE",
      "CONTACT_MANQUANT",
      "DOUBLON",
    ]);
  });
});

describe("accord et désabonnement", () => {
  it("INFORMATION exige l'accord de chaque fiche ; PRATIQUE part à tous", async () => {
    await dossier({ participants: [participant()] });
    const d = await dossier({
      payeurEmail: "accord@example.test",
      participants: [participant({ email: "accord@example.test", accordInformation: true })],
    });
    const information = await calculerAudience(inscrits(), INFORMATION);
    expect(information.destinataires.map((x) => x.nomAffiche)).toEqual([
      `${d.participants[0].prenoms} Fictif`,
    ]);
    expect(information.ecartes.map((e) => e.motif)).toEqual([
      "SANS_ACCORD",
      "SANS_ACCORD",
      "SANS_ACCORD",
    ]);
    expect((await calculerAudience(inscrits(), PRATIQUE)).destinataires).toHaveLength(3);
  });

  describe("payeur et participant : la même personne, ou deux fiches", () => {
    const MEME = { email: "meme@example.test", telephone: "+2250700007777" };
    const AUTRE = { email: "autre@example.test", telephone: "+2250700006666" };
    /** `nom` / `prenoms` / contacts / accord du payeur, puis du participant. */
    const deux = (
      payeur: { nom?: string; prenoms?: string; accord?: boolean } & Partial<typeof MEME>,
      lui: { nom?: string; prenoms?: string; accord?: boolean } & Partial<typeof MEME>,
      type: "INDIVIDUELLE" | "GROUPE" = "INDIVIDUELLE",
    ) => {
      const contact = { ...MEME, ...payeur };
      return dossier({
        type,
        payeurNom: payeur.nom ?? "Kone",
        payeurPrenoms: payeur.prenoms ?? "Aya",
        payeurEmail: contact.email,
        payeurTelephone: contact.telephone,
        accordInformation: payeur.accord ?? false,
        participants: [
          participant({
            nom: lui.nom ?? "Kone",
            prenoms: lui.prenoms ?? "Aya",
            email: lui.email ?? MEME.email,
            telephone: lui.telephone ?? MEME.telephone,
            accordInformation: lui.accord ?? false,
          }),
        ],
      });
    };
    const CANAUX_CONTACTS = [
      ["EMAIL", "email"],
      ["WHATSAPP", "telephone"],
    ] as const;

    it("les deux accords ne se combinent pas : chaque fiche suit le sien", async () => {
      for (const [payeur, lui] of [
        [true, false],
        [false, true],
      ]) {
        await viderCommunication();
        await deux({ accord: payeur }, { accord: lui });
        const { destinataires, ecartes } = await calculerAudience(inscrits(), INFORMATION);
        const source = (d: { source: string }) => d.source.split(":")[0];
        expect(destinataires.map(source)).toEqual([payeur ? "payeur" : "participant"]);
        expect(destinataires[0].variables).toMatchObject({
          montantDu: formatFCFA(70000),
          formule: expect.any(String),
        });
        expect(ecartes).toMatchObject([
          {
            cle: expect.stringMatching(payeur ? /^participant:/ : /^payeur:/),
            motif: "SANS_ACCORD",
          },
        ]);
      }
    });

    it.each([
      ["mêmes nom et adresse", { telephone: AUTRE.telephone }],
      ["mêmes nom et numéro", { email: AUTRE.email }],
      ["même nom seulement", AUTRE],
      ["numéro absent d'un seul côté", { telephone: "" }],
    ])("homonymes, %s : jamais le contact de celui qui n'a rien accepté", async (_cas, contact) => {
      await deux(AUTRE, { ...MEME, ...contact, accord: true });
      for (const [canal, champ] of CANAUX_CONTACTS) {
        const { destinataires, ecartes } = await calculerAudience(inscrits(), {
          canal,
          categorie: "INFORMATION",
        });
        const attendu = { ...MEME, ...contact }[champ];
        expect(destinataires.map((d) => d.cle)).toEqual(attendu ? [attendu] : []);
        for (const d of destinataires) expect(d.source).toMatch(/^participant:/);
        expect(destinataires.length + ecartes.length).toBe(2);
        expect(ecartes).toContainEqual(
          expect.objectContaining({ cle: expect.stringMatching(/^payeur:/), motif: "SANS_ACCORD" }),
        );
      }
    });

    it("un découpage différent du nom désigne deux personnes", async () => {
      await deux({ prenoms: "Aya", nom: "Marie Kone" }, { prenoms: "Aya Marie", nom: "Kone" });
      const { destinataires, ecartes } = await calculerAudience(inscrits(), PRATIQUE);
      expect(destinataires).toHaveLength(1);
      expect(ecartes).toMatchObject([{ motif: "DOUBLON", nomAffiche: "Aya Marie Kone" }]);
    });

    it("PRATIQUE : aucun des deux contacts d'un homonyme n'est ignoré", async () => {
      await deux(MEME, AUTRE);
      for (const [canal, champ] of CANAUX_CONTACTS) {
        const { destinataires, ecartes } = await calculerAudience(inscrits(), {
          canal,
          categorie: "PRATIQUE",
        });
        expect(destinataires.map((d) => d.cle).sort()).toEqual([MEME[champ], AUTRE[champ]].sort());
        expect(ecartes).toEqual([]);
      }
    });

    it("le désabonnement de l'un n'écarte pas l'homonyme aux autres contacts", async () => {
      await deux({ ...MEME, accord: true }, { ...AUTRE, accord: true });
      await desabonner(MEME.email);
      const { destinataires, ecartes } = await calculerAudience(inscrits(), INFORMATION);
      expect(destinataires.map((d) => d.cle)).toEqual([AUTRE.email]);
      expect(ecartes).toMatchObject([{ email: MEME.email, motif: "DESABONNE" }]);
    });

    it("rappel d'un groupe : le montant ne va qu'au payeur, sur son contact", async () => {
      const d = await dossier({
        payeurNom: "Kone",
        payeurPrenoms: "Aya",
        payeurEmail: MEME.email,
        payeurTelephone: MEME.telephone,
        participants: [participant({ nom: "Kone", prenoms: "Aya", ...AUTRE }), participant()],
      });
      for (const [canal, champ] of CANAUX_CONTACTS) {
        const { destinataires, ecartes } = await calculerAudience(inscrits(), {
          canal,
          categorie: "PRATIQUE",
          requises: ["montantDu"],
        });
        expect(destinataires).toMatchObject([
          {
            cle: MEME[champ],
            variables: { montantDu: formatFCFA(70000), reference: d.reference },
          },
        ]);
        expect(ecartes.map((e) => e.motif)).toEqual(["DONNEE_MANQUANTE", "DONNEE_MANQUANTE"]);
      }
    });

    it("la fiche sans la donnée du message laisse la place à l'autre du même contact", async () => {
      // Le payeur, préféré, n'a pas de formule dans un groupe dont il ne fait pas partie.
      const d = await dossier({
        payeurEmail: MEME.email,
        participants: [participant({ email: MEME.email }), participant()],
      });
      const { destinataires, ecartes } = await calculerAudience(inscrits(), {
        ...PRATIQUE,
        requises: ["formule"],
      });
      const [premier] = d.participants.filter((p) => p.email === MEME.email);
      expect(destinataires.map((x) => x.source)).toContain(`participant:${premier.id}`);
      expect(destinataires).toHaveLength(2);
      expect(ecartes).toMatchObject([
        { cle: `payeur:${d.id}`, motif: "DONNEE_MANQUANTE" },
      ]);
    });
  });

  const TELEPHONE = "+2250700008888";
  /** Fiche partagée : même adresse (e-mail) ou même numéro (WhatsApp, adresses distinctes). */
  const CANAUX = [
    {
      canal: "EMAIL",
      cle: "partage@example.test",
      partage: () => ({ email: "partage@example.test" }),
      adresse: (rang: string) => (rang === "refus" ? "Partage@Example.test " : "partage@example.test"),
    },
    {
      canal: "WHATSAPP",
      cle: TELEPHONE,
      partage: () => ({ telephone: TELEPHONE }),
      adresse: (rang: string) => `${rang}@example.test`,
    },
  ] as const;

  /** Lance la campagne et vérifie que la ligne et son lien sont ceux de la fiche retenue. */
  async function verifierLancement(
    canal: "EMAIL" | "WHATSAPP",
    attendu: { nomAffiche: string; email: string; variables: object },
  ) {
    await seConnecter(await administrateur());
    const creee = await creerCampagne({
      nom: "Campagne fictive",
      canal,
      modeWhatsApp: canal === "WHATSAPP" ? "LIEN" : undefined,
      categorie: "INFORMATION",
      objet: canal === "EMAIL" ? "Objet fictif" : undefined,
      corps: "Bonjour {{prenom}}. {{lienDesabonnement}}",
      cible: { type: "INSCRITS" },
    });
    if (!creee.ok) throw new Error(JSON.stringify(creee.erreurs));
    const envoyes: Courriel[] = [];
    definirMailer({ envoyer: async (c) => void envoyes.push(c) });
    await expect(lancerCampagne({ campagneId: creee.id })).resolves.toMatchObject({ ok: true });
    const lignes = await db.destinataireCampagne.findMany({
      where: { campagneId: creee.id, statut: { not: "ECARTE" } },
    });
    expect(lignes).toMatchObject([attendu]);
    let texte = envoyes[0]?.texte;
    if (canal === "WHATSAPP") {
      const produit = await produireLienWhatsApp(lignes[0].id);
      if (!produit.ok) throw new Error(JSON.stringify(produit.erreurs));
      texte = new URL(produit.lien).searchParams.get("text")!;
    }
    const jeton = /desabonnement\?jeton=([^\s&]+)/.exec(texte)![1];
    await seDesabonner(decodeURIComponent(jeton));
    const contacts = await db.contactCommunication.findMany({
      where: { desabonneLe: { not: null } },
    });
    expect(contacts.map((c) => c.email ?? c.telephone).sort()).toEqual(
      canal === "WHATSAPP" ? [TELEPHONE, attendu.email] : [attendu.email],
    );
  }

  describe.each(CANAUX)("$canal, contact partagé", ({ canal, cle, partage, adresse }) => {
    const information = () => calculerAudience(inscrits(), { canal, categorie: "INFORMATION" });

    async function verifierRetenu(prenom: string, email: string, reference: string) {
      const attendu = {
        cle,
        nomAffiche: `${prenom} Fictif`,
        email,
        variables: { prenom, nom: "Fictif", reference },
      };
      const { destinataires, ecartes } = await information();
      expect(destinataires).toMatchObject([attendu]);
      await verifierLancement(canal, attendu);
      return ecartes;
    }

    it("payeur sans accord et participant consentant : le consentant", async () => {
      const d = await dossier({
        payeurPrenoms: "Payeur",
        payeurEmail: canal === "EMAIL" ? adresse("") : "payeur@example.test",
        ...(canal === "WHATSAPP" && { payeurTelephone: TELEPHONE }),
        participants: [
          participant({
            prenoms: "Consentant",
            email: adresse("consentant"),
            accordInformation: true,
            ...partage(),
          }),
        ],
      });
      const ecartes = await verifierRetenu("Consentant", adresse("consentant"), d.reference);
      expect(ecartes).toMatchObject([{ nomAffiche: "Payeur Fictif", motif: "SANS_ACCORD" }]);
    });

    it("deux dossiers, un refus puis un accord : la fiche de l'accord", async () => {
      const commun = (rang: string) =>
        canal === "EMAIL"
          ? { payeurEmail: adresse(rang) }
          : { payeurEmail: adresse(rang), payeurTelephone: TELEPHONE };
      // Participants sans accord, à des contacts distincts : seuls les payeurs partagent.
      await dossier({ payeurPrenoms: "Refus", ...commun("refus") });
      const accord = await dossier({
        payeurPrenoms: "Accord",
        accordInformation: true,
        ...commun("accord"),
      });
      const ecartes = await verifierRetenu("Accord", adresse("accord"), accord.reference);
      expect(ecartes.map((e) => e.motif)).toEqual(["SANS_ACCORD", "SANS_ACCORD", "SANS_ACCORD"]);
    });

    it("désabonnement : toute fiche du contact partagé est écartée", async () => {
      await dossier({
        payeurPrenoms: "Payeur",
        payeurEmail: canal === "EMAIL" ? adresse("") : "parti@example.test",
        ...(canal === "WHATSAPP" && { payeurTelephone: TELEPHONE }),
        participants: [
          participant({
            prenoms: "Consentant",
            email: adresse("consentant"),
            accordInformation: true,
            ...partage(),
          }),
        ],
      });
      await (canal === "EMAIL"
        ? desabonner(cle)
        : db.contactCommunication.create({ data: { telephone: cle, desabonneLe: new Date() } }));
      const { destinataires, ecartes } = await information();
      expect(destinataires).toEqual([]);
      expect(ecartes.map((e) => e.motif)).toEqual(["SANS_ACCORD", "DESABONNE"]);
    });
  });

  it("un désabonné est écarté des seules informations, sur les deux canaux", async () => {
    await dossier({ payeurEmail: "parti@example.test", accordInformation: true });
    await desabonner("parti@example.test");
    for (const canal of ["EMAIL", "WHATSAPP"] as const) {
      const options = { canal, categorie: "INFORMATION" } as const;
      const filtre = inscrits({ destinataires: "PAYEURS" });
      expect((await calculerAudience(filtre, options)).ecartes).toMatchObject([
        { motif: "DESABONNE" },
      ]);
    }
    expect(await cles({ destinataires: "PAYEURS" })).toEqual(["parti@example.test"]);
  });

  it("toutes les lectures passent par la transaction reçue", async () => {
    await dossier({ accordInformation: true });
    await expect(
      db.$transaction((tx) => calculerAudience(inscrits(), INFORMATION, tx)),
    ).resolves.toBeDefined();
  });
});

describe("clubs et comité", () => {
  const club = (reference: string, statut: "PAYE" | "ANNULE" | "EN_ATTENTE_PAIEMENT") =>
    db.inscriptionClub.create({
      data: {
        reference,
        nomClub: `Club Fictif ${reference}`,
        ville: "Ville Fictive",
        contactNom: "Fictif",
        contactPrenoms: "Contact",
        contactFonction: "Secrétaire",
        contactEmail: `${reference}@example.test`,
        contactTelephone: "+2250700000003",
        montantFcfa: 1000,
        statut,
      },
    });

  it("clubs : statut de cotisation, annulés exclus", async () => {
    await club("a", "PAYE");
    await club("b", "ANNULE");
    await club("c", "EN_ATTENTE_PAIEMENT");
    const tous = await calculerAudience(cible({ type: "CLUBS" }), PRATIQUE);
    expect(tous.destinataires.map((d) => d.cle)).toEqual(["c@example.test", "a@example.test"]);
    const payes = await calculerAudience(cible({ type: "CLUBS", statuts: ["PAYE"] }), PRATIQUE);
    expect(payes.destinataires).toMatchObject([
      { variables: { club: "Club Fictif a", montantDu: null, formule: null } },
    ]);
  });

  const comite = (selection: object) => cible({ type: "COMITE", ...selection });

  it("sélections, coordonnées du profil et comptes actifs seulement", async () => {
    const admin = await administrateur();
    const chef = await responsable("transport");
    const simple = await membre("transport");
    await compte({ actif: false });
    await db.profilComite.create({
      data: {
        compteId: simple.id,
        nom: "Nom Fictif",
        prenoms: "Prénom Fictif",
        emailContact: "contact-profil@example.test",
        telephone: "+2250700000010",
        whatsapp: "+2250700000011",
      },
    });
    const emails = async (selection: object) =>
      (await calculerAudience(comite(selection), PRATIQUE)).destinataires
        .map((d) => d.cle)
        .sort();
    expect(await emails({ selection: "TOUS" })).toEqual(
      [admin.email, chef.email, "contact-profil@example.test"].sort(),
    );
    expect(await emails({ selection: "COMMISSION", commission: "transport" })).toHaveLength(2);
    expect(await emails({ selection: "RESPONSABLES" })).toEqual([chef.email]);
    expect(await emails({ selection: "ROLE", role: "ADMINISTRATEUR" })).toEqual([admin.email]);
    const whatsapp = await calculerAudience(comite({ selection: "TOUS" }), WHATSAPP);
    expect(whatsapp.destinataires).toMatchObject([
      { cle: "+2250700000011", variables: { prenom: "Prénom Fictif", nom: "Nom Fictif" } },
    ]);
    expect(whatsapp.ecartes.map((e) => e.motif)).toEqual(["CONTACT_MANQUANT", "CONTACT_MANQUANT"]);
  });

  it("la préférence de courriel d'un compte n'écarte que lui", async () => {
    const coupe = await compte({ rappelsCourriel: false });
    const autre = await compte();
    for (const { id } of [coupe, autre]) {
      await db.profilComite.create({
        data: { compteId: id, emailContact: "commun@example.test" },
      });
    }
    const audience = await calculerAudience(comite({ selection: "TOUS" }), INFORMATION);
    expect(audience.destinataires).toMatchObject([
      { cle: "commun@example.test", nomAffiche: autre.nom },
    ]);
    expect(audience.ecartes).toMatchObject([
      { cle: `compte:${coupe.id}`, motif: "DESABONNE" },
    ]);
  });

  it("INFORMATION respecte la préférence de courriel et le désabonnement", async () => {
    await compte({ rappelsCourriel: false });
    const parti = await compte();
    await desabonner(parti.email);
    const audience = await calculerAudience(comite({ selection: "TOUS" }), INFORMATION);
    expect(audience.ecartes.map((e) => e.motif)).toEqual(["DESABONNE", "DESABONNE"]);
    expect(
      (await calculerAudience(comite({ selection: "TOUS" }), PRATIQUE)).destinataires,
    ).toHaveLength(2);
  });
});

describe("aperçus", () => {
  const entree = {
    cible: { type: "INSCRITS" },
    canal: "EMAIL",
    categorie: "PRATIQUE",
    objet: "Objet fictif",
    corps: "{{prenom}} doit {{montantDu}}",
  };

  it("compte les destinataires, les écartés et les données manquantes", async () => {
    await dossier({ participants: [participant(), participant()] });
    await seConnecter(await habilite());
    await expect(apercuAudience(entree)).resolves.toMatchObject({
      ok: true,
      nombreDestinataires: 1,
      nombreEcartes: 2,
      ecartesParMotif: { DONNEE_MANQUANTE: 2 },
    });
    await expect(apercuAudience({ ...entree, corps: undefined })).resolves.toMatchObject({
      nombreDestinataires: 3,
      nombreEcartes: 0,
    });
  });

  it("rend le message, avec un lien factice et sans créer de contact", async () => {
    const d = await dossier({ accordInformation: true });
    await seConnecter(await administrateur());
    const resultat = await apercuMessage({
      ...entree,
      categorie: "INFORMATION",
      destinataire: d.payeurEmail,
    });
    expect(resultat).toMatchObject({ ok: true, rendu: { ok: true } });
    expect(JSON.stringify(resultat)).toContain(LIEN_DESABONNEMENT_FACTICE);
    expect(await db.contactCommunication.count()).toBe(0);
    await expect(
      apercuMessage({ ...entree, destinataire: "absent@example.test" }),
    ).resolves.toMatchObject({ ok: false });
  });

  it("refuse selon les droits", async () => {
    const comite = {
      ...entree,
      cible: { type: "COMITE", selection: "COMMISSION", commission: "transport" },
    };
    await expect(apercuAudience(entree)).resolves.toMatchObject({ ok: false });
    await seConnecter(await responsable("transport"));
    for (const action of [apercuAudience, apercuMessage]) {
      await expect(action(entree)).resolves.toMatchObject({ ok: false });
    }
    await expect(apercuAudience(comite)).resolves.toMatchObject({ ok: true });
    await seConnecter(await membre("transport"));
    await expect(apercuAudience(comite)).resolves.toMatchObject({ ok: false });
    await expect(apercuMessage(comite)).resolves.toMatchObject({ ok: false });
  });
});
