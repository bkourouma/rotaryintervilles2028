// Droits, liste et actions de l’administration des profils. Moteur et session simulés.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FicheProfil } from "@/server/profils/lectures";

const moteur = vi.hoisted(() => ({
  role: "MEMBRE",
  lireAnnuaire: vi.fn(),
  lireProfilMembre: vi.fn(),
  masquerProfil: vi.fn(),
  reafficherProfil: vi.fn(),
  changerOrdreAffichage: vi.fn(),
  poserTemoin: vi.fn(),
}));

vi.mock("@/server/profils/actions/profils", () => moteur);
vi.mock("@/server/projet/profil", () => ({
  profilConnecte: async () => ({ id: "moi", role: moteur.role, actif: true }),
}));
vi.mock("@/server/auth/garde", () => ({
  compteConnecte: async () => ({ acteur: "moi", role: moteur.role }),
}));
vi.mock("@/server/auth/session", () => ({ nomCookie: (nom: string) => nom }));
vi.mock("@/components/admin/temoin", () => ({ poserTemoin: moteur.poserTemoin }));

class Redirection extends Error {
  constructor(readonly adresse: string) {
    super(adresse);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Redirection(adresse);
  },
  RedirectType: { replace: "replace" },
}));

import PageCorriger from "@/app/admin/(espace)/annuaire/profils/[compteId]/page";
import PageGestion from "@/app/admin/(espace)/annuaire/profils/page";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { masquer, ordonner } from "@/components/admin/profils/gestion/actions";
import { aUnProfil, repartir } from "@/components/admin/profils/gestion/affichage";

const vide = {
  compteId: "c1",
  nomCompte: "Compte Fictif",
  actif: true,
  civilite: null,
  nom: null,
  prenoms: null,
  fonctionComite: null,
  clubRotary: null,
  fonctionClub: null,
  classification: null,
  ville: null,
  biographie: null,
  anneeEntreeRotary: null,
  distinctions: null,
  ordreAffichage: null,
  telephone: null,
  emailContact: null,
  whatsapp: null,
  photoId: null,
  commissions: [],
  complet: false,
  manques: ["nom"],
  masque: false,
  public: false,
} as FicheProfil;

const corriger = () => PageCorriger({ params: Promise.resolve({ compteId: "c1" }) });

const formulaire = (saisies: Record<string, string>) => {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(saisies)) donnees.set(cle, valeur);
  return donnees;
};

beforeEach(() => {
  vi.resetAllMocks();
  moteur.role = "MEMBRE";
});

describe("droits", () => {
  it("ferme les deux pages à un membre avant toute lecture", async () => {
    for (const page of [PageGestion(), corriger()]) {
      expect((await page).type).toBe(ReserveAdministrateurs);
    }
    expect(moteur.lireAnnuaire).not.toHaveBeenCalled();
    expect(moteur.lireProfilMembre).not.toHaveBeenCalled();
  });

  it("les ouvre à un administrateur", async () => {
    moteur.role = "ADMINISTRATEUR";
    moteur.lireAnnuaire.mockResolvedValue({ ok: true, profils: [vide] });
    expect((await PageGestion()).type).not.toBe(ReserveAdministrateurs);
    moteur.lireProfilMembre.mockResolvedValue({ ok: false, erreurs: { compteId: ["Introuvable."] } });
  });

  it("dit un profil introuvable dans la page, avec un retour à la gestion", async () => {
    moteur.role = "ADMINISTRATEUR";
    moteur.lireProfilMembre.mockResolvedValue({ ok: false, erreurs: { compteId: ["Introuvable."] } });
    const rendu = renderToStaticMarkup(createElement("main", null, await corriger()));
    expect(rendu).toContain("Profil introuvable");
    expect(rendu).toContain('href="/admin/annuaire/profils"');
    expect(rendu).not.toMatch(/DAL-|CLB-/);
  });
});

describe("liste", () => {
  it("sépare les incomplets sans doublon ni perte", () => {
    const complet = { ...vide, compteId: "c2", complet: true };
    expect(repartir([vide, complet])).toEqual({ incomplets: [vide], complets: [complet] });
  });

  it("ne propose de masquer qu’un profil qui existe", () => {
    expect(aUnProfil(vide)).toBe(false);
    expect(aUnProfil({ ...vide, ordreAffichage: 0 })).toBe(true);
    expect(aUnProfil({ ...vide, masque: true })).toBe(true);
  });
});

describe("actions", () => {
  const retour = "/admin/annuaire/profils/c1";

  it("masque puis revient à la fiche avec une annonce", async () => {
    moteur.masquerProfil.mockResolvedValue({ ok: true });
    await expect(masquer({}, formulaire({ compteId: "c1", retour }))).rejects.toThrow(retour);
    expect(moteur.masquerProfil).toHaveBeenCalledWith("c1");
    expect(moteur.poserTemoin.mock.calls[0][1].code).toBe("profil-gestion.masque");
  });

  it("transmet l’ordre tel quel, vide compris, et le garde après un refus", async () => {
    moteur.changerOrdreAffichage.mockResolvedValue({ ok: false, erreurs: { ordre: ["Refus."] } });
    const etat = await ordonner({}, formulaire({ compteId: "c1", ordre: "abc", retour }));
    expect(moteur.changerOrdreAffichage).toHaveBeenCalledWith({ compteId: "c1", ordre: "abc" });
    expect(etat.valeurs).toEqual({ ordre: "abc" });
  });
});
