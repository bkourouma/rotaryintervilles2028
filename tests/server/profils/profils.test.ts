import { BIOGRAPHIE, CHAMPS_COMPLETS, COORDONNEES, profilEnBase, viderProfils } from "./helpers";
import { administrateur, compte, membre, seConnecter } from "../projet/helpers";

import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { db } from "@/server/db";
import * as actions from "@/server/profils/actions/profils";
import {
  lireProfilsPublics,
  type ProfilPublic,
  type ProfilPublicCommission,
  type ProfilsPublics,
} from "@/server/profils/lectures";
import {
  COORDONNEES_INTERDITES,
  nettoyerTexte,
  profilSchema,
} from "@/server/profils/validation";

vi.mock("next/headers", async () => (await import("../projet/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  await viderProfils();
  vi.mocked(revalidatePath).mockClear();
});

const tous = (publics: ProfilsPublics): ProfilPublic[] => [
  ...publics.poles.flatMap((p) => p.commissions.flatMap((c) => c.profils)),
  ...publics.sansCommission,
];
const nombrePublics = async () => tous(await lireProfilsPublics()).length;
const rafraichi = () => vi.mocked(revalidatePath).mock.calls.some(([c]) => c === "/comite");

async function monProfil() {
  const resultat = await actions.lireMonProfil();
  if (!resultat.ok) throw new Error("lecture refusée");
  return resultat.profil;
}

describe("complétude et publication", () => {
  it("publie dès que complet, et retire dès qu'un élément manque", async () => {
    const moi = await compte();
    await seConnecter(moi);
    expect((await monProfil()).manques).toEqual([
      "nom",
      "prenoms",
      "fonctionComite",
      "photo",
      "biographie",
    ]);

    await expect(actions.modifierMonProfil(CHAMPS_COMPLETS)).resolves.toEqual({ ok: true });
    expect((await monProfil()).manques).toEqual(["photo"]);
    expect(rafraichi()).toBe(false);

    await db.profilComite.update({
      where: { compteId: moi.id },
      data: { photoId: "a".repeat(32) },
    });
    expect(await monProfil()).toMatchObject({ complet: true, public: true });
    expect(await nombrePublics()).toBe(1);

    await actions.modifierMonProfil({ biographie: "x".repeat(79) });
    expect(rafraichi()).toBe(true);
    expect((await monProfil()).manques).toEqual(["biographie"]);
    expect(await nombrePublics()).toBe(0);

    await actions.modifierMonProfil({ biographie: "x".repeat(80) });
    expect(await nombrePublics()).toBe(1);
  });

  it("ne compte la biographie qu'après nettoyage", async () => {
    const moi = await compte();
    await profilEnBase(moi.id);
    await seConnecter(moi);
    await actions.modifierMonProfil({ biographie: `${"<b></b>".repeat(30)}court` });
    expect(await monProfil()).toMatchObject({ biographie: "court", complet: false });
  });

  it("masque et réaffiche, par un administrateur", async () => {
    const cible = await compte();
    await profilEnBase(cible.id);
    await seConnecter(await administrateur());

    await expect(actions.masquerProfil(cible.id)).resolves.toEqual({ ok: true });
    expect(await nombrePublics()).toBe(0);
    expect(rafraichi()).toBe(true);
    await expect(actions.masquerProfil(cible.id)).resolves.toEqual({ ok: true });
    await expect(actions.reafficherProfil(cible.id)).resolves.toEqual({ ok: true });
    expect(await nombrePublics()).toBe(1);
    expect(
      (await db.journalAudit.findMany({ orderBy: { createdAt: "asc" } })).map((l) => l.action),
    ).toEqual(["PROFIL_MASQUE", "PROFIL_REAFFICHE"]);
  });

  it("ne publie jamais un compte désactivé", async () => {
    const eteint = await compte({ actif: false });
    await profilEnBase(eteint.id);
    expect(await nombrePublics()).toBe(0);
  });

  it("liste les profils incomplets des comptes actifs", async () => {
    const complet = await compte();
    await profilEnBase(complet.id);
    const vide = await compte();
    await compte({ actif: false });
    const admin = await administrateur();
    await seConnecter(admin);
    const resultat = await actions.listerProfilsIncomplets();
    expect(resultat.ok && resultat.profils.map((p) => p.compteId).sort()).toEqual(
      [vide.id, admin.id].sort(),
    );
  });
});

describe("lecture publique", () => {
  it("ne contient ni coordonnée, ni e-mail, ni identifiant de compte ou de ligne", async () => {
    const moi = await membre("transport", { email: "connexion-secrete@example.test" });
    const ligne = await profilEnBase(moi.id, {
      ...COORDONNEES,
      telephone: "+2250700000011",
      whatsapp: "+2250700000012",
    });
    const publics = await lireProfilsPublics();
    const [profil] = tous(publics);
    expect(Object.keys(profil).sort()).toEqual(
      [
        "anneeEntreeRotary",
        "biographie",
        "civilite",
        "classification",
        "clubRotary",
        "distinctions",
        "fonctionClub",
        "fonctionComite",
        "nom",
        "photoId",
        "prenoms",
        "role",
        "ville",
      ].sort(),
    );
    const texte = JSON.stringify(publics);
    for (const interdit of [moi.id, ligne.id, "0700000011", "0700000012", "@"]) {
      expect(texte).not.toContain(interdit);
    }
    expectTypeOf<keyof ProfilPublic>().toEqualTypeOf<
      | "civilite"
      | "nom"
      | "prenoms"
      | "fonctionComite"
      | "photoId"
      | "biographie"
      | "clubRotary"
      | "fonctionClub"
      | "classification"
      | "ville"
      | "anneeEntreeRotary"
      | "distinctions"
    >();
    expectTypeOf<keyof ProfilPublicCommission>().toEqualTypeOf<keyof ProfilPublic | "role">();
  });

  it("regroupe par commission et trie", async () => {
    const double = await compte({
      appartenances: [
        { commission: "transport", role: "RESPONSABLE" },
        { commission: "finances", role: "MEMBRE" },
      ],
    });
    await profilEnBase(double.id, { nom: "Zed" });
    await profilEnBase((await membre("transport")).id, { nom: "Abel" });
    await profilEnBase((await membre("transport")).id, { nom: "Yves", ordreAffichage: 1 });
    await profilEnBase((await compte()).id, { nom: "Seul" });

    const publics = await lireProfilsPublics();
    const commissions = publics.poles.flatMap((p) => p.commissions);
    const de = (id: string) =>
      commissions.find((c) => c.id === id)!.profils.map((p) => [p.nom, p.role]);
    expect(de("transport")).toEqual([
      ["Yves", "MEMBRE"],
      ["Abel", "MEMBRE"],
      ["Zed", "RESPONSABLE"],
    ]);
    expect(de("finances")).toEqual([["Zed", "MEMBRE"]]);
    expect(publics.sansCommission.map((p) => p.nom)).toEqual(["Seul"]);
  });
});

describe("droits", () => {
  it("refuse à un membre le profil d'un autre et les actions d'administrateur", async () => {
    const autre = await compte();
    await profilEnBase(autre.id);
    await seConnecter(await compte());
    for (const appel of [
      actions.lireProfilMembre(autre.id),
      actions.modifierProfilMembre({ compteId: autre.id, nom: "Intrus" }),
      actions.retirerPhotoMembre(autre.id),
      actions.masquerProfil(autre.id),
      actions.reafficherProfil(autre.id),
      actions.changerOrdreAffichage({ compteId: autre.id, ordre: 1 }),
      actions.listerProfilsIncomplets(),
    ]) {
      await expect(appel).resolves.toMatchObject({ ok: false });
    }
    await expect(
      db.profilComite.findUnique({ where: { compteId: autre.id } }),
    ).resolves.toMatchObject({ nom: "Essai", masqueLe: null, ordreAffichage: null });
    await expect(db.journalAudit.count()).resolves.toBe(0);
  });

  it("ignore l'ordre et le masquage glissés dans la saisie d'un membre", async () => {
    const moi = await compte();
    await profilEnBase(moi.id, { masqueLe: new Date() });
    await seConnecter(moi);
    await actions.modifierMonProfil({ ordreAffichage: 1, masqueLe: null, compteId: "x" });
    await expect(
      db.profilComite.findUnique({ where: { compteId: moi.id } }),
    ).resolves.toMatchObject({ ordreAffichage: null, masqueLe: expect.any(Date) });
  });

  it("laisse un administrateur corriger et ordonner, sans coordonnées au journal", async () => {
    const cible = await compte();
    await seConnecter(await administrateur());
    await expect(
      actions.modifierProfilMembre({ compteId: cible.id, ...COORDONNEES }),
    ).resolves.toEqual({ ok: true });
    await expect(
      actions.changerOrdreAffichage({ compteId: cible.id, ordre: "3" }),
    ).resolves.toEqual({ ok: true });
    await expect(actions.modifierProfilMembre({ compteId: "inconnu" })).resolves.toMatchObject({
      ok: false,
      erreurs: { compteId: expect.any(Array) },
    });
    const journal = JSON.stringify(await db.journalAudit.findMany());
    expect(journal).toContain("telephone, emailContact, whatsapp");
    expect(journal).not.toContain("0700000011");
    expect(journal).not.toContain("example.test");
  });
});

describe("annuaire", () => {
  it("donne les coordonnées, inclut les comptes sans profil et filtre", async () => {
    const avec = await membre("transport", { email: "secret-connexion@example.test" });
    await profilEnBase(avec.id, { ...COORDONNEES, clubRotary: "Club Fictif Élan" });
    const sans = await compte({ nom: "Sans Profil Fictif" });
    await compte({ nom: "Désactivé Fictif", actif: false });
    await seConnecter(sans);

    const lire = async (filtres?: unknown) => {
      const resultat = await actions.lireAnnuaire(filtres);
      if (!resultat.ok) throw new Error("lecture refusée");
      return resultat.profils;
    };
    const tout = await lire();
    expect(tout.map((p) => p.compteId).sort()).toEqual([avec.id, sans.id].sort());
    expect(JSON.stringify(tout)).toContain(COORDONNEES.emailContact);
    expect(JSON.stringify(tout)).not.toContain("secret-connexion");
    expect(JSON.stringify(tout)).not.toContain("photo160");
    for (const filtres of [
      { nom: "fictif essai" },
      { commission: "transport" },
      { club: "elan" },
    ]) {
      expect((await lire(filtres)).map((p) => p.compteId)).toEqual([avec.id]);
    }
    expect((await lire({ nom: "sans profil" })).map((p) => p.compteId)).toEqual([sans.id]);
  });
});

describe("textes", () => {
  it("rend le HTML inoffensif et retire les caractères trompeurs", async () => {
    expect(nettoyerTexte("<script>alert(1)</script> a < b > c <img src=x onerror=y")).toBe(
      "alert(1) a c img src=x onerror=y",
    );
    expect(nettoyerTexte("a\u202Eb\u0000c\u200Bd\n e")).toBe("abcd e");
    expect(nettoyerTexte("un\r\n\r\n\r\n\r\ndeux", true)).toBe("un\n\ndeux");

    await seConnecter(await compte());
    await actions.modifierMonProfil({ biographie: `<p onclick="x">${BIOGRAPHIE}</p><<b>>` });
    const profil = await monProfil();
    expect(profil.biographie).not.toMatch(/[<>]/);
    expect(profil.biographie).toBe(BIOGRAPHIE.trim());
  });

  it("borne les longueurs et valide les coordonnées", () => {
    expect(profilSchema.safeParse({ biographie: "a".repeat(1200) }).success).toBe(true);
    expect(profilSchema.safeParse({ biographie: "a".repeat(1201) }).success).toBe(false);
    expect(profilSchema.safeParse({ telephone: "12" }).success).toBe(false);
    expect(profilSchema.safeParse({ emailContact: "pas-une-adresse" }).success).toBe(false);
    expect(profilSchema.safeParse({ anneeEntreeRotary: "1800" }).success).toBe(false);
    expect(profilSchema.parse({ ville: "  ", whatsapp: "", nom: null })).toEqual({
      ville: null,
      whatsapp: null,
      nom: null,
    });
  });
});

describe("aucune coordonnée dans les champs publics", () => {
  const CHAMPS = [
    "nom",
    "prenoms",
    "fonctionComite",
    "clubRotary",
    "fonctionClub",
    "classification",
    "ville",
    "biographie",
    "distinctions",
  ] as const;
  const INTERDITS = [
    "membre.fictif@example.test",
    "Écrire à contact@example.test.",
    "0700000000",
    "07 00 00 00 00",
    "07.00.00.00.00",
    "07-00-00-00-00",
    "(07) 00 00 00 00",
    "+225 07 00 00 00 00",
    "00225 0700000000",
    "07\u200b00000000",
    "07/00/00/00/11",
    "07,00,00,00,11",
    "07, 00, 00, 00, 11",
    "07_00_00_00_11",
    "a @ example.test",
    "a@ example.test",
    "20 19 20 15 20",
    "Depuis 2015, 07 00 00 00 11",
    "Tél. : 07 00 00 00 00 (soir)",
    "wa.me/2250700000000",
    "https://WA.ME/message",
    ...["|", ":", ";", "·", "*", " | ", " ; ", " · ", ", ", " - "].map((separateur) =>
      ["07", "00", "00", "00", "11"].join(separateur),
    ),
    "+225|07|00|00|00|11",
    "+225 27 22 00 00 11",
    "2722000011",
    "27, 22, 44, 55, 66",
    "+33 612 345 678",
    "33 612 345 678",
    "0700 000 011",
    "En 2024, 0700000011",
    "En 2024, 150 000 enfants. 07 00 00 00 11",
    "2015, 2016. 05.00.00.00.11",
    "a @ example . test",
    "a @ example .test",
    "a@example . test",
    "a (at) example.test",
    "a [AT] example . test",
  ];
  const ADMIS = [
    "2010-2024",
    "Président (2010-2012), trésorier (2015 – 2016)",
    "Paul Harris Fellow 2012, 2019",
    "District 9101, 45e Réunion de 2028",
    "Membre depuis 1998 - 250 heures de service",
    "Club @ Daloa",
    "depuis 2015",
    "45e",
    "promotions 2012, 2015, 2019",
    "Promotions 2012 / 2015 / 2019",
    "Fellow en 2012 2015 2019",
    "promotions 2012, 2015, 2019, 45 membres",
    "Suivre @ Daloa. Puis au club.",
  ];
  /** Fictives, telles qu'un membre les écrirait. */
  const BIOGRAPHIES = [
    "En 2024, 150 000 enfants ont été vaccinés",
    "En 2019, 25 000 000 FCFA ont été levés",
    "Depuis 2015, 120 000 arbres",
    "Président en 2022. 200 000 FCFA par bourse",
    "En 2024 150 000 enfants ont été vaccinés pendant la campagne fictive.",
    "Depuis 2015, 120.000 arbres plantés ; en 2023, 45 000 de plus.",
    "Collecte de 2021 : 12 500 000 francs CFA pour trois écoles fictives.",
    "Budget géré en 2020 : 1 500 000 000 FCFA, puis 2 000 000 000 de francs.",
    "Gouverneur du District 9101, 2019-2020. 45 clubs visités.",
    "Présidente (2017-2018), 2 forages. Trésorière (2019/2020), 350 000 FCFA par mois.",
    "Mandat du 01/07/2021 - 30/06/2022, 12 actions menées.",
    "Bourses de 150 000, 200 000 et 300 000 FCFA attribuées chaque année.",
    "Fellow 2012, 2015, 2019. 1 000 dollars versés à chaque fois.",
    "Médecin depuis 1998.\n\n2005 : 3 500 consultations gratuites.\n2010 : 12 000 consultations.",
    "En 2018, 25000000 FCFA réunis pour un centre de santé fictif.",
    "Clubs jumelés en 2003, 2007, 2011 et 2016 ; 2,5 tonnes de livres envoyées.",
    "Né en 1970, 3 enfants. Entré au Rotary en 2001, 100 % d'assiduité depuis 2010.",
    "Action « Eau » (2016), 85 000 bénéficiaires dans 24 villages fictifs.",
  ];

  it.each(BIOGRAPHIES)("admet « %s »", (biographie) => {
    const lu = profilSchema.safeParse({ biographie });
    expect(lu.error?.issues).toBeUndefined();
  });

  it.each(CHAMPS)("%s", (champ) => {
    for (const valeur of INTERDITS) {
      const lu = profilSchema.safeParse({ [champ]: valeur });
      expect(lu.error?.issues, valeur).toMatchObject([
        { path: [champ], message: COORDONNEES_INTERDITES },
      ]);
    }
    for (const valeur of ADMIS) {
      expect(profilSchema.safeParse({ [champ]: valeur }).success, valeur).toBe(true);
    }
  });

  it("refuse l'écriture et laisse les champs de coordonnées libres", async () => {
    await seConnecter(await compte());
    await expect(
      actions.modifierMonProfil({ biographie: `${BIOGRAPHIE} 07 00 00 00 00` }),
    ).resolves.toMatchObject({ ok: false, erreurs: { biographie: [COORDONNEES_INTERDITES] } });
    expect(await db.profilComite.count()).toBe(0);
    await expect(actions.modifierMonProfil(COORDONNEES)).resolves.toEqual({ ok: true });
  });
});
