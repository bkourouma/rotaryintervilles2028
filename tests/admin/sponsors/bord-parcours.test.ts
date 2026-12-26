// Les pages du bord face au vrai moteur : un MEMBRE ne voit que l’indicateur, et une demande
// se convertit sans doublon. Données fictives.
import {
  demandePartenariat,
  entreprise,
  habiliteSponsoring,
  sansCommission,
  seConnecter,
  versementValide,
  viderSponsors,
} from "../../server/sponsors/helpers";

import type { ReactElement } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageAFaire from "@/app/admin/(espace)/sponsors/a-faire/page";
import PageDemandes from "@/app/admin/(espace)/sponsors/demandes/page";
import PageSponsors from "@/app/admin/(espace)/sponsors/page";
import PageReglages from "@/app/admin/(espace)/sponsors/reglages/page";
import { convertirDemande } from "@/components/admin/sponsors/bord/actions";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../../server/sponsors/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));
// Le bandeau lit le témoin : sans objet ici, et `prerender` n’attend pas de composant client.
vi.mock("@/components/admin/BandeauResultat", () => ({ BandeauResultat: () => null }));

beforeEach(viderSponsors);

async function html(element: ReactElement): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}
const demandes = async () =>
  html(await PageDemandes({ searchParams: Promise.resolve({}) }));

function formulaire(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
}

describe("compte non habilité", () => {
  it("ne voit que l’indicateur, et les autres pages sont fermées", async () => {
    const habilite = await habiliteSponsoring();
    const societe = await entreprise({ creeParId: habilite.id, etape: "CONFIRME" });
    await versementValide({
      entrepriseId: societe.id,
      recuSaisiParId: habilite.id,
      valideParId: habilite.id,
      montantAttenduFcfa: 4321,
    });
    await demandePartenariat({ organisation: "Entreprise Demandeuse Fictive" });
    await seConnecter(await sansCommission());

    const bord = await html(await PageSponsors());
    expect(bord).toContain("Sponsors confirmés");
    expect(bord).toContain("réservé");
    for (const secret of [societe.raisonSociale, "FCFA", "/entreprises", "/reglages"]) {
      expect(bord).not.toContain(secret);
    }
    expect(await html(await PageAFaire())).toContain("Page réservée");
    expect(await demandes()).toContain("Page réservée");
    expect(await demandes()).not.toContain("Demandeuse");
    expect(await html(await PageReglages())).toContain("réservée aux administrateurs");
  });
});

describe("conversion d’une demande", () => {
  it("propose de rattacher quand le nom est pris, et ne crée pas de doublon", async () => {
    const habilite = await habiliteSponsoring();
    const societe = await entreprise({
      creeParId: habilite.id,
      raisonSociale: "Société Fictive Alpha",
    });
    const demande = await demandePartenariat({ organisation: "société fictive  ALPHA" });
    await seConnecter(habilite);

    expect(await demandes()).toContain("Rattacher à cette entreprise");

    const refus = await convertirDemande({}, formulaire({ demandeId: demande.id }));
    expect(refus.erreurs?.entrepriseId?.[0]).toContain("existe déjà");

    await expect(
      convertirDemande({}, formulaire({ demandeId: demande.id, entrepriseId: societe.id })),
    ).rejects.toThrow(`REDIRECTION /admin/sponsors/entreprises/${societe.id}`);
    expect(await db.entreprise.count()).toBe(1);
    expect(await db.contactSponsor.count({ where: { entrepriseId: societe.id } })).toBe(1);
    expect(await demandes()).toContain("Aucune demande à traiter");
  });
});
