import { viderBase } from "../server/helpers/base";

import { randomBytes } from "node:crypto";
import { createElement, useActionState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../next.config";
import DesabonnementPage, { dynamic, metadata } from "@/app/(site)/desabonnement/page";
import sitemap from "@/app/sitemap";
import { confirmerDesabonnement } from "@/components/pages/desabonnement/actions";
import { ETAT_INITIAL } from "@/components/pages/desabonnement/etat";
import { seDesabonner } from "@/server/communication/actions/desabonnement";
import { lienDesabonnement, MESSAGES_DESABONNEMENT } from "@/server/communication/desabonnement";
import {
  MAX_DESABONNEMENTS,
  reinitialiserDebitDesabonnement,
} from "@/server/communication/desabonnement/debit";
import { db } from "@/server/db";

// L’état du formulaire reste celui de React, sauf pour rendre une réponse du serveur.
vi.mock("react", async (original) => {
  const reel = await original<typeof import("react")>();
  return { ...reel, useActionState: vi.fn(reel.useActionState) };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/communication/actions/desabonnement", async (original) => {
  const reel =
    await original<typeof import("@/server/communication/actions/desabonnement")>();
  return { seDesabonner: vi.fn(reel.seDesabonner) };
});

const EMAIL = "abonne@example.test";

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://site.example.test");
  vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
  reinitialiserDebitDesabonnement();
  vi.mocked(seDesabonner).mockClear();
  await viderBase();
  await db.contactCommunication.deleteMany();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

async function jetonValide() {
  const lien = await lienDesabonnement("EMAIL", { email: EMAIL, telephone: null });
  return new URL(lien).searchParams.get("jeton")!;
}

const contact = () => db.contactCommunication.findUniqueOrThrow({ where: { email: EMAIL } });

async function rendre(jeton?: string | string[]) {
  const page = await DesabonnementPage({ searchParams: Promise.resolve({ jeton }) });
  const html = renderToStaticMarkup(createElement(() => page));
  const texte = html.replace(/<[^>]+>/g, " ").replace(/[\u00A0\u202F]/g, " ");
  return { html, texte };
}

function envoi(jeton: string) {
  const donnees = new FormData();
  donnees.set("jeton", jeton);
  return confirmerDesabonnement(ETAT_INITIAL, donnees);
}

describe("affichage", () => {
  it("explique et propose un bouton d’envoi, sans désabonner", async () => {
    const jeton = await jetonValide();
    const { html, texte } = await rendre(jeton);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texte).toContain(
      "En confirmant, vous ne recevrez plus nos messages d’information. " +
        "Les messages pratiques liés à une inscription continueront de vous parvenir.",
    );
    expect(html).toMatch(/<form[\s>]/);
    expect(html).toMatch(/<button[^>]*type="submit"/);
    expect(texte).toContain("Ne plus recevoir les messages d’information");
    // Le jeton n’apparaît que dans le champ caché.
    expect(html.split(jeton)).toHaveLength(2);
    expect(html).toContain(`<input type="hidden" name="jeton" value="${jeton}"/>`);
    expect(texte).not.toContain(EMAIL);
    expect(seDesabonner).not.toHaveBeenCalled();
    expect((await contact()).desabonneLe).toBeNull();
  });

  it.each([
    ["absent", undefined],
    ["vide", ""],
    ["blanc", "   "],
    ["répété", ["a", "b"]],
  ])("sans jeton utilisable (%s) : contact, ni bouton ni formulaire", async (_, jeton) => {
    const { html, texte } = await rendre(jeton);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('href="/contact"');
    expect(html).not.toMatch(/<(form|button|input)[\s>]/);
    expect(texte).toContain("incomplet");
    expect(seDesabonner).not.toHaveBeenCalled();
  });
});

describe("référencement et cache", () => {
  it("n’est ni indexée, ni mise en cache, et ne transmet pas l’adresse en référent", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("strict-origin");
    expect(metadata.alternates).toBeUndefined();
    expect(dynamic).toBe("force-dynamic");
  });

  it("envoie dès la réponse HTTP un référent réduit à l’origine, sur cette seule page", async () => {
    await expect(nextConfig.headers!()).resolves.toEqual([
      {
        source: "/desabonnement",
        headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
      },
    ]);
  });

  it("est absente du plan du site", () => {
    expect(sitemap().filter(({ url }) => url.includes("desabonnement"))).toEqual([]);
  });
});

describe("réponse affichée", () => {
  it.each(["confirme", "erreur"] as const)(
    "met des apostrophes typographiques à la réponse du serveur (%s)",
    async (statut) => {
      const message = "Message d'essai : l'information.";
      vi.mocked(useActionState).mockReturnValueOnce([
        { statut, message, essai: 1 },
        () => {},
        false,
      ]);
      const { texte } = await rendre(await jetonValide());
      expect(texte).toContain("Message d’essai : l’information.");
      expect(texte).not.toContain("d&#x27;");
      expect(texte).not.toContain("l&#x27;");
    },
  );
});

describe("confirmation", () => {
  const CONFIRME = {
    statut: "confirme",
    message: MESSAGES_DESABONNEMENT.PRIS_EN_COMPTE,
    essai: 1,
  };

  it("désabonne avec un jeton signé, et répond de même au second passage", async () => {
    const jeton = await jetonValide();
    await expect(envoi(jeton)).resolves.toEqual(CONFIRME);
    const { desabonneLe } = await contact();
    expect(desabonneLe).toBeInstanceOf(Date);
    await expect(envoi(jeton)).resolves.toEqual(CONFIRME);
    expect((await contact()).desabonneLe).toEqual(desabonneLe);
  });

  it("répond de même à un jeton altéré, sans désabonner", async () => {
    const jeton = await jetonValide();
    const altere = jeton.slice(0, -2) + (jeton.at(-2) === "A" ? "B" : "A") + jeton.at(-1);
    await expect(envoi(altere)).resolves.toEqual(CONFIRME);
    expect((await contact()).desabonneLe).toBeNull();
  });

  it("rend l’erreur de limite de débit", async () => {
    for (let i = 0; i < MAX_DESABONNEMENTS * 100; i++) {
      const etat = await envoi("faux");
      if (etat.statut === "erreur") {
        expect(etat.message).toContain("Trop de demandes");
        return;
      }
    }
    expect.unreachable("la limite de débit n’a pas été atteinte");
  });
});
