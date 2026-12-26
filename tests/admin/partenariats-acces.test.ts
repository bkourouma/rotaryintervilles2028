// Demandes de partenariat : ce que rendent le tableau de bord et la page, selon le compte.
// Base de test, session, garde et actions réelles ; seul Next est remplacé.
import {
  administrateur,
  compte,
  membre,
  responsable,
  seConnecter,
  tresorier,
  viderProjet,
} from "../server/projet/helpers";

import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PagePartenariats from "@/app/admin/(espace)/partenariats/page";
import PageTableauDeBord from "@/app/admin/(espace)/page";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../server/projet/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  usePathname: () => "/admin",
  useRouter: () => ({}),
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));

const DONNEES = [
  "Organisation Fictive Zébu",
  "Contact Fictif Okapi",
  "okapi@example.test",
  "0700000009",
  "Fonction Fictive Lamantin",
  "Message fictif du pangolin.",
];

async function demande() {
  const [organisation, nomContact, email, telephone, fonction, message] = DONNEES;
  await db.partnerRequest.create({
    data: {
      organisation,
      nomContact,
      email,
      telephone,
      fonction,
      message,
      formatInteret: "AUTRE",
    },
  });
}

async function rendre(noeud: ReactNode): Promise<string> {
  const erreurs: unknown[] = [];
  const flux = await renderToReadableStream(createElement("div", null, noeud), {
    onError: (erreur) => void erreurs.push(erreur),
  });
  await flux.allReady;
  const html = await new Response(flux).text();
  if (erreurs.length > 0) throw erreurs[0];
  return html.replace(/&nbsp;|\u00A0/g, " ");
}

const tableau = async () => rendre(await PageTableauDeBord());
const partenariats = async (page?: string) =>
  rendre(await PagePartenariats({ searchParams: Promise.resolve(page ? { page } : {}) }));

beforeEach(async () => {
  await viderProjet();
  await db.partnerRequest.deleteMany();
  await demande();
});
afterEach(() => vi.restoreAllMocks());

describe.each([
  ["un membre", () => membre("transport")],
  ["un responsable de commission", () => responsable("sponsoring-partenariats")],
  ["un trésorier non habilité", () => tresorier()],
])("%s", (_nom, creer) => {
  beforeEach(async () => seConnecter(await creer()));

  it("voit le tableau de bord sans le bloc des partenariats", async () => {
    const html = await tableau();
    expect(html).toContain("Tableau de bord");
    expect(html).not.toContain("dernieres-demandes");
    expect(html).not.toContain("/admin/partenariats");
    expect(html).not.toMatch(/demandes? (reçue|de partenariat)/);
    for (const donnee of DONNEES) expect(html).not.toContain(donnee);
  });

  it("trouve la page réservée, sans nombre ni organisation", async () => {
    for (const page of [undefined, "7"]) {
      const html = await partenariats(page);
      expect(html).toContain("Page réservée");
      expect(html).toContain("<h1");
      expect(html).not.toMatch(/\d+ demandes?/);
      for (const donnee of DONNEES) expect(html).not.toContain(donnee);
    }
  });
});

describe.each([
  [
    "un habilité sponsoring",
    async () => {
      const { id } = await compte();
      return db.compteComite.update({ where: { id }, data: { sponsoring: true } });
    },
  ],
  ["un administrateur", () => administrateur()],
])("%s", (_nom, creer) => {
  beforeEach(async () => seConnecter(await creer()));

  it("voit le bloc des partenariats au tableau de bord", async () => {
    const html = await tableau();
    expect(html).toContain("dernieres-demandes");
    expect(html).toContain("Lire les demandes");
    expect(html).toContain("Organisation Fictive Zébu");
  });

  it("lit la page, même au-delà de la dernière", async () => {
    for (const page of [undefined, "7"]) {
      const html = await partenariats(page);
      expect(html).not.toContain("Page réservée");
      expect(html).toContain("1 demande de partenariat");
      for (const donnee of DONNEES) expect(html).toContain(donnee);
    }
  });
});

describe("autre échec", () => {
  it.each([
    ["le tableau de bord", tableau],
    ["la page", partenariats],
  ])("%s lève toujours", async (_nom, ouvrir) => {
    await seConnecter(await administrateur());
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(db.partnerRequest, "count").mockRejectedValue(new Error("panne fictive"));
    await expect(ouvrir()).rejects.toThrow("Lecture refusée");
  });

  it.each([
    ["le tableau de bord", tableau],
    ["la page", partenariats],
  ])("sans session, %s renvoie vers la connexion", async (_nom, ouvrir) => {
    await expect(ouvrir()).rejects.toThrow("REDIRECTION /admin/connexion");
  });
});
