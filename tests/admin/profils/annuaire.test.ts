// Annuaire interne : filtres mémorisés, liens de contact, pages et droits. Moteur simulé.
import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FicheProfil } from "@/server/profils/lectures";

const moteur = vi.hoisted(() => ({
  role: "MEMBRE",
  lireAnnuaire: vi.fn(),
  lireProfilMembre: vi.fn(),
  poses: [] as { nom: string; valeur: string; options: { maxAge?: number } }[],
  cookie: undefined as string | undefined,
}));

vi.mock("@/server/profils/actions/profils", () => moteur);
vi.mock("@/server/projet/profil", () => ({
  profilConnecte: async () => ({ id: "moi", role: moteur.role, actif: true }),
}));
vi.mock("@/components/admin/garde", () => ({
  exigerCompte: async () => ({ acteur: "moi", role: moteur.role }),
  exigerResultat: <T>(resultat: T) => resultat,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (moteur.cookie === undefined ? undefined : { value: moteur.cookie }),
    set: (nom: string, valeur: string, options: { maxAge?: number }) => {
      moteur.poses.push({ nom, valeur, options });
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));

import PageFiche from "@/app/admin/(espace)/annuaire/[compteId]/page";
import PageAnnuaire from "@/app/admin/(espace)/annuaire/page";
import {
  effacerRechercheAnnuaire,
  rechercherAnnuaire,
} from "@/components/admin/profils/annuaire/actions";
import {
  commissionsEnClair,
  coordonnees,
  faitsRotary,
  redireFiltres,
} from "@/components/admin/profils/annuaire/affichage";
import {
  ecrireFiltres,
  lireFiltres,
  SANS_FILTRES,
} from "@/components/admin/profils/annuaire/memoire";

const fiche = (surcharge: Partial<FicheProfil> = {}) =>
  ({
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
    manques: [],
    masque: false,
    public: false,
    ...surcharge,
  }) as FicheProfil;

/** Tout ce que l’arbre d’éléments porte : textes et attributs, composants non exécutés. */
function contenu(noeud: ReactNode): string {
  if (Array.isArray(noeud)) return noeud.map(contenu).join(" ");
  if (typeof noeud === "string" || typeof noeud === "number") return String(noeud);
  if (!isValidElement<Record<string, unknown>>(noeud)) return "";
  const type = typeof noeud.type === "function" ? noeud.type.name : "";
  return [type, ...Object.values(noeud.props).map((v) => contenu(v as ReactNode))].join(" ");
}

const ouvrirFiche = async (compteId: string) =>
  contenu(await PageFiche({ params: Promise.resolve({ compteId }) }));
const ouvrirAnnuaire = async () => contenu(await PageAnnuaire());

beforeEach(() => {
  moteur.role = "MEMBRE";
  moteur.cookie = undefined;
  moteur.poses.length = 0;
  moteur.lireAnnuaire.mockReset().mockResolvedValue({ ok: true, profils: [fiche()] });
});

describe("filtres mémorisés", () => {
  const filtres = { nom: "Essai", commission: "finances", club: "Club Fictif" } as const;

  it("ne sont relus que par leur compte", () => {
    const valeur = ecrireFiltres("moi", filtres);
    expect(lireFiltres(valeur, "moi")).toEqual(filtres);
    expect(lireFiltres(valeur, "autre")).toEqual(SANS_FILTRES);
    expect(lireFiltres("abîmé", "moi")).toEqual(SANS_FILTRES);
  });

  it("écarte une commission inconnue et borne la saisie", () => {
    const lu = lireFiltres(JSON.stringify(["moi", "a".repeat(300), "inconnue", 3]), "moi");
    expect(lu).toEqual({ nom: "a".repeat(100), commission: "", club: "" });
  });

  it("se disent en toutes lettres", () => {
    expect(redireFiltres(filtres)).toBe(
      "nom « Essai », commission « Finances », club « Club Fictif »",
    );
  });

  it("vont dans un cookie, jamais dans l’adresse", async () => {
    const formulaire = new FormData();
    formulaire.set("nom", "  Nom   Fictif ");
    await expect(rechercherAnnuaire(formulaire)).rejects.toThrow(/^REDIRECTION \/admin\/annuaire$/);
    expect(moteur.poses[0].valeur).toBe(JSON.stringify(["moi", "Nom Fictif", "", ""]));

    await expect(effacerRechercheAnnuaire()).rejects.toThrow(/^REDIRECTION /);
    expect(moteur.poses[1]).toMatchObject({ valeur: "", options: { maxAge: 0 } });
  });
});

describe("contacts", () => {
  it("n’offre aucun lien pour une coordonnée absente", () => {
    expect(coordonnees(fiche())).toEqual([]);
    expect(coordonnees(fiche({ emailContact: "a@example.test" })).map((c) => c.moyen)).toEqual([
      "ecrire",
    ]);
  });

  it("appelle, écrit et ouvre WhatsApp", () => {
    const liste = coordonnees(
      fiche({
        telephone: "+2250700000000",
        emailContact: "a?bcc=b@example.test",
        whatsapp: "+2250100000000",
      }),
    );
    expect(liste.map((c) => c.href)).toEqual([
      "tel:+2250700000000",
      "mailto:a%3Fbcc%3Db@example.test",
      "https://wa.me/2250100000000",
    ]);
  });

  it("dit les rôles et ne garde que les rubriques renseignées", () => {
    expect(
      commissionsEnClair([{ id: "finances", nom: "Finances", role: "RESPONSABLE" }])[0],
    ).toMatch(/^Finances \(.+\)$/);
    expect(faitsRotary(fiche({ anneeEntreeRotary: 2012 }))).toEqual([
      { terme: "Membre du Rotary depuis", fait: "2012" },
    ]);
  });
});

describe("page de l’annuaire", () => {
  it("transmet les filtres mémorisés au moteur", async () => {
    moteur.cookie = ecrireFiltres("moi", { nom: "Essai", commission: "", club: "" });
    await ouvrirAnnuaire();
    expect(moteur.lireAnnuaire).toHaveBeenCalledWith({ nom: "Essai", commission: "", club: "" });
  });

  it("propose « Mon profil » à tous, la gestion aux seuls administrateurs", async () => {
    const membre = await ouvrirAnnuaire();
    expect(membre).toContain("Mon profil");
    expect(membre).not.toContain("Gérer les profils");
    moteur.role = "ADMINISTRATEUR";
    expect(await ouvrirAnnuaire()).toContain("Gérer les profils");
  });

  it("propose d’effacer les filtres quand rien ne correspond", async () => {
    moteur.cookie = ecrireFiltres("moi", { nom: "Personne", commission: "", club: "" });
    moteur.lireAnnuaire.mockResolvedValue({ ok: true, profils: [] });
    const page = await ouvrirAnnuaire();
    expect(page).toContain("Aucun membre trouvé");
    expect(page).toContain("EffacerFiltres");
  });
});

describe("fiche d’un membre", () => {
  it("se lit dans l’annuaire, sans la lecture réservée", async () => {
    const page = await ouvrirFiche("c1");
    expect(page).toContain("Compte Fictif");
    expect(page).not.toContain("Corriger ce profil");
    expect(moteur.lireProfilMembre).not.toHaveBeenCalled();
  });

  it("propose la correction à l’administrateur", async () => {
    moteur.role = "ADMINISTRATEUR";
    const page = await ouvrirFiche("c1");
    expect(page).toContain("Corriger ce profil");
    expect(page).toContain("/admin/annuaire/profils/c1");
  });

  it("dit qu’un compte inconnu ou inactif est introuvable", async () => {
    expect(await ouvrirFiche("absent")).toContain("Membre introuvable");
  });
});
