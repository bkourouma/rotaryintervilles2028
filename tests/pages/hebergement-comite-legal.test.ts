import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import ComitePage, { metadata as metaComite } from "@/app/(site)/comite/page";
import ConfidentialitePage, {
  metadata as metaConfidentialite,
} from "@/app/(site)/confidentialite/page";
import HebergementPage, { metadata as metaHebergement } from "@/app/(site)/hebergement/page";
import MentionsPage, { metadata as metaMentions } from "@/app/(site)/mentions-legales/page";
import { bureau, poles } from "@/content/comite";
import { collectes } from "@/content/legal";
import { contactSchema, partenariatSchema } from "@/server/validation/messages";

// Aucun profil publié : la page du comité garde sa présentation par fonctions. Les profils
// sont couverts par `comite.test.ts`.
vi.mock("@/server/profils/lectures", async () => {
  const { COMMISSIONS, POLES } = await import("@/server/projet/referentiel");
  return {
    lireProfilsPublics: async () => ({
      poles: POLES.map(({ id, nom }) => ({
        id,
        nom,
        commissions: COMMISSIONS.filter(({ pole }) => pole === id).map((commission) => ({
          id: commission.id,
          nom: commission.nom,
          profils: [],
        })),
      })),
      sansCommission: [],
    }),
  };
});
const comite = await ComitePage();
const ComiteSansProfil = () => comite;

// Texte lisible : sans balises, espaces insécables ramenées à l’espace simple.
function rendre(page: ComponentType) {
  const html = renderToStaticMarkup(createElement(page));
  const texte = html
    .replace(/<sup>e<\/sup>/g, "e")
    .replace(/<[^>]+>/g, " ")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
  return { html, texte };
}

const pages = [
  ["/hebergement", HebergementPage, metaHebergement],
  ["/comite", ComiteSansProfil, metaComite],
  ["/mentions-legales", MentionsPage, metaMentions],
  ["/confidentialite", ConfidentialitePage, metaConfidentialite],
] as const;

describe.each(pages)("%s", (chemin, page, metadata) => {
  it("a un seul h1", () => {
    expect(rendre(page).html.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it("déclare son adresse canonique et une description", () => {
    expect(metadata.alternates?.canonical).toBe(chemin);
    expect(metadata.description).toBeTruthy();
  });

  it("ne nomme pas la plateforme de paiement", () => {
    expect(rendre(page).texte).not.toMatch(/cinetpay/i);
  });
});

describe("hébergement", () => {
  const { texte } = rendre(HebergementPage);

  it("reprend les tarifs de l’hôtel officiel, sans ajouter d’unité de durée", () => {
    for (const montant of ["17 000", "35 000 FCFA", "45 000 FCFA", "90 000 FCFA"]) {
      expect(texte).toContain(montant);
    }
    expect(texte).toContain("petit-déjeuner inclus");
    expect(texte).not.toMatch(/par nuit|la nuit|nuitée/i);
  });

  it("annonce les hôtels partenaires et les coordonnées à venir", () => {
    expect(texte).toContain("Autres hôtels partenaires : à venir");
    expect(texte).toContain("Coordonnées de l’hôtel à venir");
  });
});

describe("comité", () => {
  const { html, texte } = rendre(ComiteSansProfil);

  it("montre les pôles et les commissions, les responsables à venir", () => {
    for (const pole of poles) {
      expect(texte).toContain(pole.nom);
      for (const commission of pole.commissions) expect(texte).toContain(commission.nom);
    }
    expect(texte).toContain("4 pôles, 13 commissions");
    expect(texte).toContain("Les noms des responsables : à venir");
  });

  it("montre le bureau par fonctions, sans portrait ni biographie", () => {
    for (const { fonction } of bureau) expect(texte).toContain(fonction);
    expect(html).not.toMatch(/<img|<details|api\/profils/);
  });
});

describe("confidentialité", () => {
  const nombre = (id: string) => {
    const collecte = collectes.find((c) => c.id === id)!;
    return collecte.donnees.length + collecte.facultatif.length;
  };

  // Un champ ajouté au serveur doit être annoncé ici (`siteWeb` est le champ piège).
  it("annonce autant de données que les formulaires en enregistrent", () => {
    expect(nombre("contact")).toBe(Object.keys(contactSchema.shape).length - 1);
    expect(nombre("partenariat")).toBe(Object.keys(partenariatSchema.shape).length - 1);
  });

  it("signale la durée de conservation comme non fixée", () => {
    expect(rendre(ConfidentialitePage).texte).toContain("pas encore fixée : à venir");
  });
});
