import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import ConfidentialitePage from "@/app/(site)/confidentialite/page";
import { rubriquesConfidentialite } from "@/content/legal";

// Texte lisible : sans balises, espaces insécables ramenées à l’espace simple.
function texteDeLaPage(): string {
  const html = renderToStaticMarkup(createElement(ConfidentialitePage));
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

describe("confidentialité : rubriques ajoutées", () => {
  const texte = texteDeLaPage();

  it("affiche les trois nouveaux titres de rubrique", () => {
    expect(texte).toContain("Messages et désabonnement");
    expect(texte).toContain("Brouillon d’inscription");
    expect(texte).toContain("Profils du comité");
  });

  it("place les nouvelles rubriques entre « Qui les reçoit » et « Paiement »", () => {
    expect(rubriquesConfidentialite.map((r) => r.id)).toEqual([
      "destinataire",
      "messages",
      "brouillon",
      "comite",
      "paiement",
      "technique",
      "duree",
      "droits",
    ]);
  });

  it("signale l’accord facultatif pour les messages d’information, à l’inscription et au club", () => {
    const mention = "Accord pour les messages d’information (facultatif)";
    expect(texte.split(mention)).toHaveLength(3);
  });

  it("annonce le désabonnement par le lien joint aux messages", () => {
    expect(texte).toContain(
      "Vous pouvez vous désabonner à tout moment par le lien joint à ces messages.",
    );
  });

  it("dit ce que le désabonnement enregistre, selon le canal du lien", () => {
    expect(texte).toContain(
      "Le site enregistre alors ce qu’il ne doit plus utiliser pour les actualités : " +
        "votre adresse e-mail si le lien vous est arrivé par e-mail ; votre numéro et, si vous " +
        "en avez donné une, votre adresse e-mail s’il vous est arrivé par WhatsApp.",
    );
    expect(texte).not.toContain("l’adresse e-mail ou le numéro concerné");
  });

  it("indique que le brouillon d’inscription reste dans la session du navigateur", () => {
    expect(texte).toContain(
      "votre brouillon d’inscription est gardé dans la session de votre navigateur, sur votre appareil.",
    );
  });

  it("ne nomme pas la plateforme de paiement", () => {
    expect(texte).not.toMatch(/cinetpay/i);
  });
});
