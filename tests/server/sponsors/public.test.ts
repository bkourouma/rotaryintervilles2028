import {
  administrateur,
  contactSponsor,
  contrepartie,
  echange,
  engagement,
  entreprise,
  habiliteSponsoring,
  logoSponsor,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  versementRecu,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { formatsPartenariat } from "@/content/partenariat";
import { db } from "@/server/db";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import {
  changerMasquageSponsor,
  lireAffichagePublic,
  ordonnerSponsors,
} from "@/server/sponsors/actions/affichage";
import { ETAPES_SPONSOR } from "@/server/sponsors/constantes";
import {
  lireSponsorsPublics,
  type FormatSponsor,
  type GroupeSponsors,
  type ImageLogo,
  type SponsorPublic,
} from "@/server/sponsors/public";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let creeParId: string;

beforeEach(async () => {
  await viderSponsors();
  creeParId = (await habiliteSponsoring()).id;
  seDeconnecter();
});

type Champs = Partial<Parameters<typeof entreprise>[0]>;

/** Sponsor public : confirmé, avec logo. */
async function sponsor(champs: Champs = {}) {
  const cree = await entreprise({ creeParId, etape: "CONFIRME", ...champs });
  return { ...cree, logo: await logoSponsor({ entrepriseId: cree.id }) };
}

const noms = async () =>
  (await lireSponsorsPublics()).flatMap(({ sponsors }) => sponsors.map(({ nom }) => nom));

/** Tous les chemins de clés d'une valeur, à toute profondeur. */
function chemins(valeur: unknown, prefixe = ""): string[] {
  if (Array.isArray(valeur)) return valeur.flatMap((v) => chemins(v, `${prefixe}[]`));
  if (typeof valeur !== "object" || valeur === null) return [prefixe];
  return Object.entries(valeur).flatMap(([cle, v]) => chemins(v, `${prefixe}.${cle}`));
}

describe("lecture publique", () => {
  it("a un type limité au nom, au logo, au site web et au format", () => {
    expectTypeOf(lireSponsorsPublics).returns.resolves.toEqualTypeOf<
      GroupeSponsors<SponsorPublic>[]
    >();
    expectTypeOf<SponsorPublic>().toEqualTypeOf<{
      nom: string;
      logo: ImageLogo;
      logoTresClair?: boolean;
      siteWeb: string | null;
      format: FormatSponsor | null;
    }>();
    expectTypeOf<keyof ImageLogo>().toEqualTypeOf<"src" | "srcSet" | "largeur" | "hauteur">();
    expectTypeOf<keyof FormatSponsor>().toEqualTypeOf<"code" | "libelle">();
    expectTypeOf<keyof GroupeSponsors<SponsorPublic>>().toEqualTypeOf<"format" | "sponsors">();
  });

  it("ne laisse sortir aucune donnée interne, toutes étant remplies", async () => {
    const { id: valideur } = await administrateur();
    const cree = await sponsor({
      raisonSociale: "INTERNE Société Fictive SARL",
      nomPublic: "Société Fictive",
      siteWeb: "https://societe-fictive.example.test/accueil",
      secteur: "INTERNE secteur",
      adresse: "INTERNE adresse",
      notes: "INTERNE notes",
      porteurId: creeParId,
      ordreAffichage: 1,
    });
    const entrepriseId = cree.id;
    await contactSponsor({
      entrepriseId,
      nom: "INTERNE",
      prenoms: "INTERNE",
      fonction: "INTERNE",
      email: "interne@example.test",
      telephone: "+2250700000099",
      principal: true,
    });
    await engagement({
      entrepriseId,
      format: "AUTRE",
      libelleAutre: "INTERNE libellé",
      description: "INTERNE description",
      montantPromisFcfa: 7654321,
      valeurEstimeeFcfa: 7654322,
    });
    await versementRecu({
      entrepriseId,
      montantAttenduFcfa: 7654323,
      recuSaisiParId: creeParId,
      valideParId: valideur,
      valideLe: new Date(),
    });
    await echange({
      entrepriseId,
      auteurId: creeParId,
      resume: "INTERNE résumé",
      prochaineAction: "INTERNE action",
      relanceLe: "2027-04-01",
    });
    await contrepartie({ entrepriseId, libelle: "INTERNE contrepartie", responsableId: creeParId });
    await db.changementEtape.create({
      data: { entrepriseId, auteurId: creeParId, apres: "CONFIRME", motif: "INTERNE motif" },
    });

    const adresse = `/api/sponsors/logo/${cree.logo.id}?taille=`;
    const groupes = await lireSponsorsPublics();
    // Égalité stricte : une clé de trop, même `undefined`, fait échouer le test.
    expect(groupes).toStrictEqual([
      {
        format: { code: "AUTRE", libelle: "Autre" },
        sponsors: [
          {
            nom: "Société Fictive",
            logo: {
              src: `${adresse}fictive-grande`,
              srcSet: `${adresse}fictive-petite 200w, ${adresse}fictive-grande 400w`,
              largeur: 400,
              hauteur: 200,
            },
            siteWeb: "https://societe-fictive.example.test/accueil",
            format: { code: "AUTRE", libelle: "Autre" },
          },
        ],
      },
    ]);
    expect([...new Set(chemins(groupes))].sort()).toEqual([
      "[].format.code",
      "[].format.libelle",
      "[].sponsors[].format.code",
      "[].sponsors[].format.libelle",
      "[].sponsors[].logo.hauteur",
      "[].sponsors[].logo.largeur",
      "[].sponsors[].logo.src",
      "[].sponsors[].logo.srcSet",
      "[].sponsors[].nom",
      "[].sponsors[].siteWeb",
    ]);
    const texte = JSON.stringify(groupes);
    for (const interdit of [
      "INTERNE",
      "interne@",
      "+225",
      "76543",
      entrepriseId,
      creeParId,
      ...cree.logo.declinaisons.map(({ nomStockage }) => nomStockage),
    ]) {
      expect(texte).not.toContain(interdit);
    }
  });

  it("ne retient que les sponsors confirmés, avec logo et non masqués", async () => {
    for (const etape of ETAPES_SPONSOR) await sponsor({ etape, nomPublic: etape });
    await entreprise({ creeParId, etape: "CONFIRME", nomPublic: "Sans logo" });
    await sponsor({ masqueeDuSite: true, nomPublic: "Masquée" });
    expect(await noms()).toEqual(["CONFIRME"]);
  });

  it("est vide sans sponsor", async () => {
    expect(await lireSponsorsPublics()).toEqual([]);
  });

  it("suit aussitôt un changement d'étape", async () => {
    const { id } = await sponsor({ etape: "EN_NEGOCIATION" });
    expect(await noms()).toHaveLength(0);
    await db.entreprise.update({ where: { id }, data: { etape: "CONFIRME" } });
    expect(await noms()).toHaveLength(1);
    await db.entreprise.update({ where: { id }, data: { etape: "SANS_SUITE" } });
    expect(await noms()).toHaveLength(0);
  });

  it("affiche la raison sociale à défaut de nom public", async () => {
    await sponsor({ raisonSociale: "Société Fictive A", nomPublic: null });
    await sponsor({ raisonSociale: "Société Fictive B", nomPublic: "  " });
    expect(await noms()).toEqual(["Société Fictive A", "Société Fictive B"]);
  });

  it("regroupe par format dans l'ordre du contenu, sans engagement en dernier", async () => {
    await sponsor({ nomPublic: "Sans engagement" });
    for (const { code } of [...formatsPartenariat].reverse()) {
      const { id } = await sponsor({ nomPublic: code });
      await engagement({ entrepriseId: id, format: code });
    }
    const groupes = await lireSponsorsPublics();
    expect(groupes.map(({ format }) => format)).toEqual([
      ...formatsPartenariat.map(({ code, libelle }) => ({ code, libelle })),
      null,
    ]);
    expect(groupes.at(-1)!.sponsors).toMatchObject([{ nom: "Sans engagement", format: null }]);
  });

  it.each([
    ["javascript:alert(1)"],
    ["data:text/html,<script>1</script>"],
    ["https://compte:secret@example.test/"],
    ["societe-fictive.example.test"],
    [null],
  ])("ne donne aucun lien pour une adresse non sûre en base : %s", async (siteWeb) => {
    await sponsor({ siteWeb });
    const [{ sponsors }] = await lireSponsorsPublics();
    expect(sponsors[0].siteWeb).toBeNull();
  });
});

describe("réglage de l'affichage par un habilité", () => {
  async function connecter() {
    await seConnecter({ id: creeParId } as Parameters<typeof seConnecter>[0]);
  }

  it("retire un sponsor du site et l'y remet, sans changer son étape", async () => {
    const { id } = await sponsor();
    await connecter();

    await expect(changerMasquageSponsor({ entrepriseId: id, masquee: true })).resolves.toEqual({
      ok: true,
    });
    expect(await noms()).toEqual([]);
    expect(await db.entreprise.findUniqueOrThrow({ where: { id } })).toMatchObject({
      etape: "CONFIRME",
      masqueeDuSite: true,
    });
    // Répété : aucun effet, aucune trace de plus.
    await changerMasquageSponsor({ entrepriseId: id, masquee: true });
    await changerMasquageSponsor({ entrepriseId: id, masquee: false });
    expect(await noms()).toHaveLength(1);
    expect(
      await db.journalAudit.findMany({
        where: { cible: id },
        orderBy: { id: "asc" },
        select: { acteur: true, action: true, details: true },
      }),
    ).toEqual(
      expect.arrayContaining([
        { acteur: creeParId, action: "SPONSOR_RETIRE_DU_SITE", details: null },
        { acteur: creeParId, action: "SPONSOR_REMIS_SUR_LE_SITE", details: null },
      ]),
    );
    expect(await db.journalAudit.count({ where: { cible: id } })).toBe(2);
  });

  it("refuse une saisie incomplète ou une entreprise absente", async () => {
    const { id } = await sponsor({ masqueeDuSite: true });
    await seConnecter(await administrateur());
    // Une valeur absente ne doit pas remettre le sponsor en ligne.
    await expect(changerMasquageSponsor({ entrepriseId: id })).resolves.toMatchObject({
      ok: false,
      erreurs: { masquee: expect.any(Array) },
    });
    await expect(
      changerMasquageSponsor({ entrepriseId: "inexistante", masquee: true }),
    ).resolves.toMatchObject({ ok: false });
    for (const entrepriseIds of [[], [id, id], [id, "inexistante"], undefined]) {
      await expect(ordonnerSponsors({ entrepriseIds })).resolves.toMatchObject({
        ok: false,
        erreurs: { entrepriseIds: expect.any(Array) },
      });
    }
    expect(await noms()).toEqual([]);
    expect(await db.entreprise.findUniqueOrThrow({ where: { id } })).toMatchObject({
      ordreAffichage: 0,
    });
  });

  it("classe les sponsors ; les nouveaux viennent à la suite, par nom", async () => {
    const [a, b, c] = [
      await sponsor({ nomPublic: "Alpha fictive" }),
      await sponsor({ nomPublic: "Bêta fictive" }),
      await sponsor({ nomPublic: "Gamma fictive" }),
    ];
    expect(await noms()).toEqual(["Alpha fictive", "Bêta fictive", "Gamma fictive"]);
    await seConnecter(await administrateur());
    await expect(ordonnerSponsors({ entrepriseIds: [c.id, a.id, b.id] })).resolves.toEqual({
      ok: true,
    });
    await sponsor({ nomPublic: "Écho fictive" });
    await sponsor({ nomPublic: "Delta fictive" });
    expect(await noms()).toEqual([
      "Gamma fictive",
      "Alpha fictive",
      "Bêta fictive",
      "Delta fictive",
      "Écho fictive",
    ]);
  });

  it("réserve l'ordre aux administrateurs, et le dit à l'écran", async () => {
    const { id } = await sponsor();
    await connecter();
    expect(await lireAffichagePublic()).toMatchObject({ droits: { ordonner: false } });
    await expect(ordonnerSponsors({ entrepriseIds: [id] })).resolves.toEqual({
      ok: false,
      erreurs: { _global: [DROITS_INSUFFISANTS] },
    });
    expect(await db.entreprise.findUniqueOrThrow({ where: { id } })).toMatchObject({
      ordreAffichage: 0,
    });
    await seConnecter(await administrateur());
    expect(await lireAffichagePublic()).toMatchObject({ droits: { ordonner: true } });
  });

  it("montre tous les sponsors confirmés, en ligne ou non, dans le même ordre", async () => {
    const enLigne = await sponsor({ nomPublic: "A" });
    const masquee = await sponsor({ nomPublic: "B", masqueeDuSite: true });
    const sansLogo = await entreprise({ creeParId, etape: "CONFIRME", nomPublic: "C" });
    await sponsor({ nomPublic: "D", etape: "CONTACTE" });
    await connecter();
    const lu = await lireAffichagePublic();
    expect(lu).toMatchObject({
      ok: true,
      groupes: [
        {
          format: null,
          sponsors: [
            { entrepriseId: enLigne.id, nom: "A", masquee: false, enLigne: true },
            { entrepriseId: masquee.id, nom: "B", masquee: true, enLigne: false },
            { entrepriseId: sansLogo.id, nom: "C", logo: null, masquee: false, enLigne: false },
          ],
        },
      ],
    });
    expect(JSON.stringify(lu)).toContain(`/api/sponsors/entreprises/${masquee.id}/logo?taille=`);
  });

  it.each([
    ["sans session", async () => seDeconnecter()],
    ["compte simple", async () => seConnecter(await sansCommission())],
    ["trésorerie", async () => seConnecter(await tresorier())],
  ])("refuse tout : %s", async (_, ouvrir) => {
    const { id, raisonSociale } = await sponsor();
    await ouvrir();
    for (const resultat of [
      await lireAffichagePublic(),
      await changerMasquageSponsor({ entrepriseId: id, masquee: true }),
      await ordonnerSponsors({ entrepriseIds: [id] }),
    ]) {
      expect(resultat).toEqual({ ok: false, erreurs: { _global: [expect.any(String)] } });
      expect(JSON.stringify(resultat)).not.toContain(raisonSociale);
    }
    expect(await db.entreprise.findUniqueOrThrow({ where: { id } })).toMatchObject({
      masqueeDuSite: false,
      ordreAffichage: 0,
    });
  });
});
