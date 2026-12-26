import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  appliquerFiltres,
  basculerFiltre,
  effacerFiltres,
  voirStatutEnListe,
} from "@/components/admin/projet/activites/actions";
import { ActivitesVides } from "@/components/admin/projet/activites/CadreActivites";
import { repartir } from "@/components/admin/projet/activites/colonnes";
import { type EcranActivites, lireEcran } from "@/components/admin/projet/activites/donnees";
import type { Filtres } from "@/components/admin/projet/activites/filtres";
import {
  COOKIE_FILTRES,
  ecrireFiltres,
  relireFiltres,
} from "@/components/admin/projet/activites/memoriser";
import { voirActivites } from "@/components/admin/projet/activites/raccourcis";
import { Tableau } from "@/components/admin/projet/activites/Tableau";
import { compteConnecte } from "@/server/auth/garde";
import { lireCalendrier, listerActivitesVisibles } from "@/server/projet/actions/lectures";
import type { ResumeActivite } from "@/server/projet/lectures/vues";
import { type Profil, profilConnecte } from "@/server/projet/profil";

const boite = vi.hoisted(() => ({ cookies: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => (boite.cookies.has(nom) ? { value: boite.cookies.get(nom) } : undefined),
    set: (nom: string, valeur: string) => boite.cookies.set(nom, valeur),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  RedirectType: { replace: "replace" },
  redirect: (adresse: string) => {
    throw new Error(`redirection ${adresse}`);
  },
}));
vi.mock("@/server/auth/garde", () => ({ compteConnecte: vi.fn() }));
vi.mock("@/server/projet/profil", () => ({ profilConnecte: vi.fn() }));
vi.mock("@/server/projet/actions/lectures", () => ({
  listerActivitesVisibles: vi.fn(),
  lireCalendrier: vi.fn(),
}));
vi.mock("@/components/admin/projet/socle/soumissionsStatut", () => ({ soumettreStatut: vi.fn() }));

const MOI = "compte1";
const activite = (id: string, champs: Partial<ResumeActivite> = {}): ResumeActivite => ({
  id,
  titre: `Activité ${id}`,
  commission: "transport",
  nomCommission: "Transport",
  statut: "A_FAIRE",
  motifBlocage: null,
  priorite: "NORMALE",
  avancement: 0,
  dateDebut: null,
  echeance: null,
  enRetard: false,
  responsable: null,
  participants: [],
  etiquettes: [],
  sousTaches: { faites: 0, total: 0 },
  ...champs,
});
const profil = (champs: Partial<Profil> = {}): Profil => ({
  id: MOI,
  nom: "Personne Fictive 1",
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  appartenances: [{ commission: "transport", role: "MEMBRE" }],
  ...champs,
});

const formulaire = (champs: Record<string, string>) => {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return donnees;
};
const memoire = () => relireFiltres(MOI, boite.cookies.get(COOKIE_FILTRES));
const retenir = (filtres: Filtres) =>
  boite.cookies.set(COOKIE_FILTRES, ecrireFiltres(MOI, filtres));
const LISTE = /^redirection \/admin\/projet\/activites$/;

beforeEach(() => {
  boite.cookies.clear();
  vi.mocked(compteConnecte).mockResolvedValue({ acteur: MOI } as never);
  vi.mocked(profilConnecte).mockResolvedValue(profil());
});

describe("mémoire des filtres", () => {
  it("ne se relit que pour le même compte", () => {
    const cookie = ecrireFiltres(MOI, { texte: "salle" });
    expect(cookie).not.toContain(MOI);
    expect(relireFiltres(MOI, cookie)).toEqual({ texte: "salle" });
    expect(relireFiltres("compte2", cookie)).toEqual({});
  });

  it("vaut « aucun filtre » si le cookie est absent ou abîmé", () => {
    for (const valeur of [undefined, "", "{", "[]", "null", '["x",{"texte":"a"}]']) {
      expect(relireFiltres(MOI, valeur)).toEqual({});
    }
  });
});

describe("raccourci voirActivites", () => {
  it("remplace les filtres mémorisés puis ouvre la liste", async () => {
    retenir({ texte: "ancien", priorite: "HAUTE" });
    await expect(
      voirActivites(formulaire({ commission: "transport", enRetard: "on", responsableId: "c2" })),
    ).rejects.toThrow(LISTE);
    expect(memoire()).toEqual({ commission: "transport", enRetard: true, personne: "c2" });
  });

  it("ignore les valeurs invalides ; sans champ, efface tout", async () => {
    retenir({ texte: "ancien" });
    await expect(
      voirActivites(formulaire({ commission: "inconnue", statut: "FAUX", responsableId: "<b>" })),
    ).rejects.toThrow(LISTE);
    expect(memoire()).toEqual({});
  });

  it("exige une session avant d’écrire", async () => {
    vi.mocked(compteConnecte).mockResolvedValue(null as never);
    for (const action of [
      voirActivites,
      appliquerFiltres,
      effacerFiltres,
      basculerFiltre,
      voirStatutEnListe,
    ]) {
      await expect(action(formulaire({ statut: "EN_COURS" }))).rejects.toThrow(
        "redirection /admin/connexion",
      );
    }
    expect(boite.cookies.size).toBe(0);
  });
});

describe("actions des filtres", () => {
  it("n’écrit jamais un filtre dans l’adresse et revient à la vue", async () => {
    await expect(
      appliquerFiltres(
        formulaire({
          texte: "nom cherché",
          personne: "c2",
          retour: "/admin/projet/activites/calendrier?mois=2027-03&semaine=2027-03-01",
        }),
      ),
    ).rejects.toThrow(
      /^redirection \/admin\/projet\/activites\/calendrier\?mois=2027-03&semaine=2027-03-01$/,
    );
    expect(memoire()).toEqual({ texte: "nom cherché", personne: "c2" });
  });

  it("efface tout", async () => {
    retenir({ texte: "a" });
    await expect(effacerFiltres(formulaire({}))).rejects.toThrow(LISTE);
    expect(memoire()).toEqual({});
  });

  it("bascule « Mes activités » et « En retard » sans toucher aux autres", async () => {
    retenir({ commission: "transport" });
    const basculer = async (bascule: string) => {
      await expect(basculerFiltre(formulaire({ bascule }))).rejects.toThrow(LISTE);
      return memoire();
    };
    expect(await basculer("personne")).toEqual({ commission: "transport", personne: MOI });
    expect(await basculer("enRetard")).toMatchObject({ enRetard: true, personne: MOI });
    expect(await basculer("personne")).toEqual({ commission: "transport", enRetard: true });
    expect(await basculer("enRetard")).toEqual({ commission: "transport" });
  });

  it("passe d’une colonne à la liste de son statut", async () => {
    retenir({ texte: "a" });
    await expect(voirStatutEnListe(formulaire({ statut: "TERMINEE" }))).rejects.toThrow(LISTE);
    expect(memoire()).toEqual({ texte: "a", statut: "TERMINEE" });
  });
});

describe("lecture commune", () => {
  const visibles = [
    activite("a1", { responsable: { id: "c2", nom: "Personne Fictive 2" } }),
    activite("a2", { participants: [{ id: MOI, nom: "Personne Fictive 1" }] }),
    activite("a3", { statut: "BLOQUEE" }),
  ];
  beforeEach(() => {
    vi.mocked(lireCalendrier).mockReset();
    vi.mocked(listerActivitesVisibles).mockReset();
    vi.mocked(listerActivitesVisibles).mockImplementation(async (entree) => {
      const { statut } = entree as { statut?: string };
      const activites = visibles.filter((a) => !statut || a.statut === statut);
      return { ok: true, activites, total: activites.length, plafondAtteint: false };
    });
  });

  it("filtre la personne parmi responsables et participants, en une seule lecture", async () => {
    retenir({ personne: MOI });
    const ecran = await lireEcran();
    expect(ecran.activites.map(({ id }) => id)).toEqual(["a2"]);
    expect(ecran.visibles).toBe(3);
    expect(ecran.personnes.map(({ id }) => id)).toEqual([MOI, "c2"]);
    expect(listerActivitesVisibles).toHaveBeenCalledTimes(1);
  });

  it("applique les autres filtres et n’offre la création qu’à qui peut créer", async () => {
    retenir({ statut: "BLOQUEE" });
    expect(await lireEcran()).toMatchObject({
      activites: [{ id: "a3" }],
      commissions: ["transport"],
      peutCreer: false,
    });
    vi.mocked(profilConnecte).mockResolvedValue(
      profil({ appartenances: [{ commission: "transport", role: "RESPONSABLE" }] }),
    );
    expect((await lireEcran()).peutCreer).toBe(true);
  });
});

describe("rendu", () => {
  const rendre = (element: ReactElement) =>
    renderToStaticMarkup(element).replace(/\u00A0|&nbsp;/g, " ");
  const ecran = (champs: Partial<EcranActivites>): EcranActivites => ({
    profil: profil(),
    filtres: {},
    activites: [],
    visibles: 0,
    plafondAtteint: false,
    commissions: ["transport"],
    personnes: [],
    peutCreer: false,
    ...champs,
  });
  const vide = (champs: Partial<EcranActivites>) =>
    rendre(createElement(ActivitesVides, { ecran: ecran(champs), retour: "/admin" }));

  it("dit pourquoi c’est vide et quoi faire", () => {
    expect(vide({ filtres: { enRetard: true }, peutCreer: true })).toContain("Effacer les filtres");
    expect(vide({ peutCreer: true })).toContain("Créer la première activité");
    expect(vide({})).not.toContain("/nouvelle");
    expect(vide({ commissions: [] })).toContain("pas encore de commission");
  });

  it("offre le changement de statut selon les droits, dans le tableau", () => {
    const activites = [
      activite("libre", { participants: [{ id: MOI, nom: "Personne Fictive 1" }] }),
      activite("autre", { statut: "EN_COURS" }),
    ];
    const html = rendre(
      createElement(Tableau, {
        colonnes: repartir(activites),
        ouverte: "A_FAIRE",
        profil: profil(),
        jour: "2027-01-01",
        retour: "/admin/projet/activites/tableau",
      }),
    );
    expect(html.match(/<summary/g)).toHaveLength(1);
    expect(html).toContain('id="statut-libre"');
    expect(html).not.toContain('value="TERMINEE"');
    expect(html.match(/<section/g)).toHaveLength(5);
    expect(html).toContain("colonne=EN_COURS");
    // Rien du glisser-déposer sans JavaScript.
    expect(html).not.toContain("faire glisser");
    expect(html).not.toContain("draggable");
  });
});
