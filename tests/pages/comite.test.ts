// Page publique « Comité » avec des profils. Tout est fictif.
// Le socle des profils passe EN PREMIER : il désigne la base et le stockage de test.
import {
  BIOGRAPHIE,
  COORDONNEES,
  profilEnBase,
  viderProfils,
} from "../server/profils/helpers";
import { membre, responsable, sansCommission } from "../server/projet/helpers";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ComitePage, { dynamic } from "@/app/(site)/comite/page";
import { Comite } from "@/components/pages/comite/Comite";
import { colonnesPleines } from "@/components/pages/comite/Profils";
import { bureau } from "@/content/comite";
import { presenter } from "@/components/pages/comite/regroupement";
import type { ProfilPublic, ProfilsPublics } from "@/server/profils/lectures";
import { COMMISSIONS, POLES, type CommissionId } from "@/server/projet/referentiel";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const profil = (n: number, surcharges: Partial<ProfilPublic> = {}): ProfilPublic => ({
  civilite: "MADAME",
  nom: `Essai-${n}`,
  prenoms: "Membre Fictive",
  fonctionComite: `Fonction fictive ${n}`,
  photoId: n.toString(16).padStart(12, "a").padEnd(32, "0"),
  biographie: `Première ligne ${n}.\nSeconde ligne, <b>sans balise</b>.`,
  clubRotary: `Club Fictif ${n}`,
  fonctionClub: "Fonction au club non affichée",
  classification: "Classification non affichée",
  ville: "Ville non affichée",
  anneeEntreeRotary: 1999,
  distinctions: "Distinction non affichée",
  ...surcharges,
});

type Siege = [CommissionId, ProfilPublic, ("RESPONSABLE" | "MEMBRE")?];

const lecture = (sieges: Siege[], sans: ProfilPublic[] = []): ProfilsPublics => ({
  poles: POLES.map((pole) => ({
    id: pole.id,
    nom: pole.nom,
    commissions: COMMISSIONS.filter((commission) => commission.pole === pole.id).map(
      ({ id, nom }) => ({
        id,
        nom,
        profils: sieges
          .filter(([commission]) => commission === id)
          .map(([, qui, role = "MEMBRE"]) => ({ ...qui, role })),
      }),
    ),
  })),
  sansCommission: sans,
});

/**
 * `nombre` personnes réparties dans toutes les commissions, une sur dix sans commission. La
 * première, responsable, siège aussi dans deux autres : rappelée au même rang dans chacune.
 */
function comiteDe(nombre: number): ProfilsPublics {
  const personnes = Array.from({ length: nombre }, (_, i) => profil(i + 1));
  const cumuls: Siege[] = [1, 2].map((rang) => [COMMISSIONS[rang].id, personnes[0]]);
  return lecture(
    [
      ...cumuls,
      ...personnes
        .filter((_, i) => i % 10 !== 9)
        .map(
          (qui, i): Siege => [
            COMMISSIONS[i % COMMISSIONS.length].id,
            qui,
            i < 13 ? "RESPONSABLE" : "MEMBRE",
          ],
        ),
    ],
    personnes.filter((_, i) => i % 10 === 9),
  );
}

const lisible = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

function rendre(profils: ProfilsPublics) {
  const html = renderToStaticMarkup(createElement(Comite, { profils }));
  return { html, texte: lisible(html) };
}

const compter = (html: string, motif: RegExp) => html.match(motif)?.length ?? 0;

describe("regroupement", () => {
  const cumul = profil(1);
  const siegesDuCumul: Siege[] = [
    ["finances", cumul],
    ["transport", cumul, "RESPONSABLE"],
    ["protocole", cumul],
  ];

  it("ne donne qu’une fiche par personne, là où elle est responsable", () => {
    const { total, poles } = presenter(lecture(siegesDuCumul));
    expect(total).toBe(1);
    const commissions = poles.flatMap((pole) => pole.commissions);
    expect(commissions.map(({ nom, fiches, renvois }) => [nom, fiches.length, renvois.length])).toEqual(
      [
        ["Finances", 0, 1],
        ["Protocole", 0, 1],
        ["Transport", 1, 0],
      ],
    );
    expect(commissions[2].fiches[0].autresCommissions).toEqual(["Finances", "Protocole"]);
    expect(commissions[0].renvois[0]).toMatchObject({
      ancre: commissions[2].fiches[0].ancre,
      commissionDeLaFiche: "Transport",
      responsable: false,
    });
  });

  it("à défaut de responsabilité, garde la première commission", () => {
    const { poles } = presenter(lecture([["protocole", cumul], ["finances", cumul]]));
    expect(poles[0].commissions[0]).toMatchObject({ nom: "Finances", renvois: [] });
    expect(poles[0].commissions[0].fiches).toHaveLength(1);
  });

  it("place les responsables en tête et garde sinon l’ordre reçu", () => {
    const { poles } = presenter(
      lecture([
        ["finances", profil(3)],
        ["finances", profil(1)],
        ["finances", profil(2), "RESPONSABLE"],
      ]),
    );
    expect(poles[0].commissions[0].fiches.map(({ nom }) => nom)).toEqual([
      "Membre Fictive Essai-2",
      "Membre Fictive Essai-3",
      "Membre Fictive Essai-1",
    ]);
  });

  it("sépare pôles et commissions sans profil, sans en perdre", () => {
    const { poles, polesSansProfil } = presenter(lecture(siegesDuCumul));
    const noms = [
      ...poles.flatMap((p) => [...p.commissions.map(({ nom }) => nom), ...p.commissionsSansProfil]),
      ...polesSansProfil.flatMap((p) => p.commissions),
    ];
    expect(noms.sort()).toEqual(COMMISSIONS.map(({ nom }) => nom).sort());
  });
});

it.each([
  [40, [10, 13], 10],
  [12, [6, 8], 6],
  [13, [6, 8], 7],
  [9, [4, 5], 5],
] as const)("%i visages remplissent au mieux la dernière rangée", (total, bornes, colonnes) => {
  expect(colonnesPleines(total, bornes)).toBe(colonnes);
});

describe.each([1, 3, 12, 40])("avec %i profils", (nombre) => {
  const { html, texte } = rendre(comiteDe(nombre));
  const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map(([, niveau]) => Number(niveau));

  it("a un seul h1 et ne saute aucun niveau de titre", () => {
    expect(niveaux.filter((niveau) => niveau === 1)).toHaveLength(1);
    expect(niveaux[0]).toBe(1);
    niveaux.slice(1).forEach((niveau, i) => expect(niveau - niveaux[i]).toBeLessThanOrEqual(1));
  });

  it("présente chaque personne une seule fois, biographie comprise", () => {
    for (let n = 1; n <= nombre; n++) {
      expect(compter(html, new RegExp(`Première ligne ${n}\\.`, "g"))).toBe(1);
      expect(texte).toContain(`Membre Fictive Essai-${n} `);
      expect(texte).toContain(`Fonction fictive ${n} `);
    }
    expect(compter(html, /<details/g)).toBe(nombre);
  });

  it("rappelle dans deux autres commissions, au même rang, qui y siège aussi", () => {
    const rappels = [...html.matchAll(/<ul role="list" class="[^"]*renvois[^"]*"><li><a href="#([^"]+)"/g)];
    const ancre = `membre-${profil(1).photoId.slice(0, 12)}`;
    expect(rappels.filter(([, cible]) => cible === ancre)).toHaveLength(2);
  });

  it("n’a que des identifiants uniques et des ancres qui existent", () => {
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, ancre] of html.matchAll(/ href="#([^"]+)"/g)) expect(ids).toContain(ancre);
    for (const [, ref] of html.matchAll(/ aria-labelledby="([^"]+)"/g)) expect(ids).toContain(ref);
  });

  it("sert les photos par la route du module, dimensions fixées, nom en texte alternatif", () => {
    const images = html.match(/<img[^>]*>/g)!;
    expect(images.length).toBeGreaterThanOrEqual(nombre);
    for (const image of images) {
      expect(image).toMatch(/ src="\/api\/profils\/photo\/[0-9a-f]{32}\?taille=480"/);
      for (const taille of [160, 480, 960]) expect(image).toContain(`?taille=${taille} ${taille}w`);
      expect(image).toMatch(/ sizes="[^"]+"/);
      expect(image).toContain('width="480" height="480" loading="lazy"');
      expect(image).toMatch(/ alt="Membre Fictive Essai-\d+"/);
    }
    expect(html).not.toContain("/_next/image");
  });

  it("s’ouvre sur les visages et un sommaire quand ils sont nombreux", () => {
    expect(html.includes('aria-label="Les visages du comité"')).toBe(nombre >= 8);
    expect(html.includes('aria-label="Sommaire du comité"')).toBe(nombre >= 8);
  });

  it("n’expose que la photo, le nom, la fonction, le club et la biographie", () => {
    expect(html).not.toMatch(/non affichée|1999|mailto:|tel:|wa\.me/);
    expect(html).toContain('href="/contact"');
  });
});

describe("avec quelques profils", () => {
  it("rend la biographie en texte brut, retours à la ligne gardés", () => {
    const { html } = rendre(lecture([["finances", profil(1)]]));
    expect(html).toContain("Première ligne 1.\nSeconde ligne, &lt;b&gt;sans balise&lt;/b&gt;.");
  });

  it("montre d’abord les visages, puis le bureau et les pôles qui n’en ont pas", () => {
    const { texte } = rendre(lecture([["tourisme-decouverte", profil(1)]]));
    const place = (extrait: string) => {
      expect(texte).toContain(extrait);
      return texte.indexOf(extrait);
    };
    expect(place("Membre Fictive Essai-1")).toBeLessThan(place("Les autres pôles"));
    expect(place("Les autres pôles")).toBeLessThan(place("Le bureau"));
    expect(texte).toContain("Autres commissions du pôle : Accueil & hébergement, Gala & restauration.");
    expect(texte).not.toContain("Les noms des responsables");
  });

  it("présente les membres sans commission, et garde toute l’organisation", () => {
    const { html, texte } = rendre(lecture([], [profil(1, { clubRotary: null })]));
    expect(texte).toContain("Membres du comité");
    expect(texte).toContain("4 pôles, 13 commissions");
    expect(html).not.toContain("null");
  });

  it.each([
    ["sans commission", lecture([], [profil(1)])],
    ["en commission", lecture([["finances", profil(1)]])],
    ["les deux", lecture([["finances", profil(1)]], [profil(2)])],
  ])("donne au bureau son bloc titré, après les pôles (%s)", (_, profils) => {
    const { html, texte } = rendre(profils);
    expect(compter(html, /id="titre-bureau"/g)).toBe(1);
    expect(texte).not.toContain("Fonctions du bureau");
    const depuisLeBureau = texte.slice(texte.indexOf("Le bureau"));
    for (const { fonction } of bureau) expect(depuisLeBureau).toContain(fonction);
    expect(html.indexOf('id="titre-poles"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="titre-poles"')).toBeLessThan(html.indexOf('id="titre-bureau"'));
    expect(html.indexOf('id="titre-bureau"')).toBeLessThan(html.indexOf('id="titre-route"'));
  });

  it("ne grandit le titre des pôles que s’ils sont seuls à présenter le comité", () => {
    const classesDuTitre = (profils: ProfilsPublics) =>
      /<h2[^>]*id="titre-poles"[^>]*>/.exec(rendre(profils).html)![0];
    const taille = (balise: string) => /class="[^"]*_(m|l)_[^"]*"/.exec(balise)?.[1];
    expect(taille(classesDuTitre(lecture([])))).toBe("l");
    expect(taille(classesDuTitre(lecture([], [profil(1)])))).toBe("l");
    expect(taille(classesDuTitre(lecture([["finances", profil(1)]])))).toBe("m");
  });

  it("signale les responsables, et eux seuls", () => {
    const { texte } = rendre(
      lecture([["finances", profil(1), "RESPONSABLE"], ["finances", profil(2)]]),
    );
    expect(compter(texte, /Responsable\b/g)).toBe(1);
    expect(texte).toMatch(/Membre Fictive Essai-1 Responsable Fonction fictive 1/);
  });
});

describe("page, sur la base", () => {
  const page = async () => {
    const html = renderToStaticMarkup(await ComitePage());
    return { html, texte: lisible(html) };
  };

  beforeEach(viderProfils);

  it("est rendue à chaque requête", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("ne laisse sortir aucune coordonnée, ni l’adresse de connexion, ni un nom de fichier", async () => {
    const compte = await responsable("finances");
    await profilEnBase(compte.id, { ...COORDONNEES, photo160: "fichier-secret" });
    await profilEnBase((await sansCommission()).id, { ...COORDONNEES, nom: "Autre-Essai" });
    const { html, texte } = await page();
    expect(texte).toContain("Membre Fictif Essai");
    expect(texte).toContain("Membre Fictif Autre-Essai");
    expect(texte).toContain(BIOGRAPHIE.trim());
    for (const secret of [...Object.values(COORDONNEES), "example.test", "fichier-secret", compte.id]) {
      expect(html).not.toContain(secret);
    }
  });

  it("un profil masqué ou un compte désactivé disparaît à la requête suivante", async () => {
    const { db } = await import("@/server/db");
    const un = await membre("transport");
    const deux = await membre("transport");
    await profilEnBase(un.id, { nom: "Bientôt-Masqué" });
    await profilEnBase(deux.id, { nom: "Bientôt-Désactivé" });
    expect((await page()).texte).toMatch(/Bientôt-Désactivé.*Bientôt-Masqué/);

    await db.profilComite.update({ where: { compteId: un.id }, data: { masqueLe: new Date() } });
    await db.compteComite.update({ where: { id: deux.id }, data: { actif: false } });
    const { html, texte } = await page();
    expect(html).not.toMatch(/Bientôt|<img|<details/);
    expect(texte).toContain("Les noms des responsables : à venir");

    await db.profilComite.update({ where: { compteId: un.id }, data: { masqueLe: null } });
    expect((await page()).texte).toContain("Bientôt-Masqué");
  });

  it("n’a aucun identifiant en double dans la page rendue", async () => {
    const compte = await membre("finances", {
      appartenances: (["finances", "transport", "protocole"] as const).map((commission) => ({
        commission,
        role: "MEMBRE" as const,
      })),
    });
    await profilEnBase(compte.id);
    await profilEnBase((await responsable("finances")).id, { nom: "Autre-Essai" });
    const { html } = await page();
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(html).toContain("<img");
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ignore un profil incomplet", async () => {
    await profilEnBase((await membre("transport")).id, { biographie: "Trop courte." });
    expect((await page()).html).not.toMatch(/Trop courte|<img/);
  });
});
