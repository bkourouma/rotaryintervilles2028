import { beforeEach, describe, expect, it, vi } from "vitest";

import { decouper, rassembler, trier } from "@/components/admin/dossiers/tri";
import {
  ACTIONS_JOURNAL,
  detailLisible,
  libelleAction,
  nomActeur,
} from "@/components/admin/historique/traduction";
import {
  effacerRechercheDossiers,
  rechercherClubs,
  rechercherDossiers,
} from "@/components/admin/recherche/actions";
import {
  filtresConserves,
  lienListe,
  lireFiltresDossiers,
} from "@/components/admin/recherche/filtres";
import {
  ecrireTermes,
  lireTermes,
  nettoyerTerme,
  optionsRecherche,
} from "@/components/admin/recherche/memoire";
import { compteConnecte } from "@/server/auth/garde";

const poser = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: poser }),
}));
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));
vi.mock("@/server/auth/garde", () => ({ compteConnecte: vi.fn() }));

const dossier = (id: string, nom: string, montant: number, jour: number) => ({
  id,
  payeurNom: nom,
  payeurPrenoms: "Essai",
  montantTotalFcfa: montant,
  createdAt: new Date(Date.UTC(2027, 0, jour)),
});

describe("tri des dossiers", () => {
  const liste = [
    dossier("a", "Zed", 10, 1),
    dossier("b", "Élan", 30, 2),
    dossier("c", "abri", 30, 3),
  ];
  const ids = (tri: Parameters<typeof trier>[1]) => trier(liste, tri).map(({ id }) => id);

  it("ordonne selon le choix, sans toucher la liste reçue", () => {
    expect(ids("recents")).toEqual(["c", "b", "a"]);
    expect(ids("anciens")).toEqual(["a", "b", "c"]);
    expect(ids("nom")).toEqual(["c", "b", "a"]);
    expect(ids("montant")).toEqual(["c", "b", "a"]);
    expect(liste.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("découpe et ramène une page disparue à la dernière", () => {
    expect(decouper([1, 2, 3], 9, 2)).toMatchObject({ elements: [3], page: 2, pages: 2 });
    expect(decouper([], 3, 2)).toMatchObject({ elements: [], page: 1, pages: 0 });
  });

  it("rassemble les pages et signale le plafond", async () => {
    const tous = Array.from({ length: 250 }, (_, i) => ({ id: String(i) }));
    const lire = vi.fn(async (page: number, parPage: number) => decouper(tous, page, parPage));
    expect(await rassembler(lire)).toMatchObject({ total: 250, tronque: false });
    expect(lire).toHaveBeenCalledTimes(3);
    const borne = await rassembler(lire, 150);
    expect(borne.elements).toHaveLength(150);
    expect(borne.tronque).toBe(true);
  });
});

describe("filtres d’adresse", () => {
  it("ne garde que les valeurs des listes fermées", () => {
    expect(
      lireFiltresDossiers({ statut: "PAYE", formule: "X", tri: "nom", page: "0" }),
    ).toEqual({
      statut: "PAYE",
      formule: undefined,
      typeDossier: undefined,
      tri: "nom",
      page: 1,
    });
  });

  it("ne reporte ni recherche ni club dans les liens", () => {
    const conserves = filtresConserves("dossiers", {
      statut: "PAYE",
      tri: "recents",
      recherche: "secret",
      club: "secret",
    });
    expect(lienListe("dossiers", conserves, 2)).toBe("/admin/dossiers?statut=PAYE&page=2");
    expect(filtresConserves("clubs", { statut: "ANNULE", tri: "nom" })).toEqual({
      statut: "ANNULE",
    });
  });
});

describe("mémoire de la recherche", () => {
  const formulaire = (champs: Record<string, string>) => {
    const donnees = new FormData();
    for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
    return donnees;
  };

  beforeEach(() => {
    poser.mockClear();
    vi.mocked(compteConnecte).mockResolvedValue({
      acteur: "compte-essai",
      nom: "Compte d’essai",
      role: "MEMBRE",
    });
  });

  it("relit ce qui a été écrit et ignore un cookie abîmé", () => {
    const termes = { recherche: "Éloïse", club: "Club Fictif" };
    expect(lireTermes(ecrireTermes(termes))).toEqual(termes);
    for (const abime of [undefined, "{", "{}", "[1,2]"]) {
      expect(lireTermes(abime)).toEqual({ recherche: "", club: "" });
    }
    expect(nettoyerTerme(`  ${"x".repeat(200)}  `)).toHaveLength(100);
  });

  it("protège le cookie", () => {
    expect(optionsRecherche(60, true)).toEqual({
      httpOnly: true,
      sameSite: "strict",
      secure: true,
      path: "/admin",
      maxAge: 60,
    });
  });

  it("mémorise les termes et redirige sans eux", async () => {
    await expect(
      rechercherDossiers(
        formulaire({ recherche: "nom@example.test", statut: "PAYE", tri: "montant" }),
      ),
    ).rejects.toThrow("REDIRECTION /admin/dossiers?statut=PAYE&tri=montant");
    expect(poser).toHaveBeenCalledWith(
      "comite_recherche_dossiers",
      ecrireTermes({ recherche: "nom@example.test", club: "" }),
      expect.objectContaining({ path: "/admin", httpOnly: true }),
    );
  });

  it("efface, et sépare les clubs des dossiers", async () => {
    await expect(effacerRechercheDossiers(formulaire({ recherche: "x" }))).rejects.toThrow(
      "REDIRECTION /admin/dossiers",
    );
    expect(poser).toHaveBeenLastCalledWith(
      "comite_recherche_dossiers",
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
    await expect(rechercherClubs(formulaire({ club: "Fictif" }))).rejects.toThrow(
      "REDIRECTION /admin/clubs",
    );
    expect(poser).toHaveBeenLastCalledWith(
      "comite_recherche_clubs",
      expect.any(String),
      expect.anything(),
    );
  });

  it("n’écrit rien sans session", async () => {
    vi.mocked(compteConnecte).mockResolvedValue(null);
    await expect(rechercherDossiers(formulaire({ recherche: "x" }))).rejects.toThrow(
      "REDIRECTION /admin/connexion",
    );
    expect(poser).not.toHaveBeenCalled();
  });
});

describe("historique", () => {
  const reperes = {
    paiements: new Map([["paiement-essai-1", 1]]),
    participants: new Map([["participant-essai-1", "Exemple Zoé"]]),
  };

  it("traduit chaque action connue et garde un repli lisible", () => {
    for (const code of Object.keys(ACTIONS_JOURNAL)) {
      expect(libelleAction(code)).not.toContain("_");
    }
    expect(libelleAction("ACTION_NOUVELLE")).toBe("Action nouvelle");
  });

  it("nomme l’auteur", () => {
    expect(nomActeur({ acteur: "id", acteurNom: "Compte d’essai" })).toBe("Compte d’essai");
    expect(nomActeur({ acteur: "payeur", acteurNom: null })).toBe("Payeur");
    expect(nomActeur({ acteur: "CINETPAY", acteurNom: null })).toBe("Prestataire");
    expect(nomActeur({ acteur: "script:essai", acteurNom: null })).toBe("Système");
  });

  it("remplace identifiants et codes sans nommer le prestataire", () => {
    const lire = (action: string, details: string) => detailLisible(action, details, reperes);
    expect(lire("PAIEMENT_INITIE", "paiement paiement-essai-1 (CINETPAY) : 10 FCFA")).toBe(
      "Paiement 1 (en ligne) : 10 FCFA",
    );
    expect(lire("PAIEMENT_DECLARE", "paiement paiement-essai-1 : 10 FCFA, ORANGE_MONEY")).toBe(
      "Paiement 1 : 10 FCFA, Orange Money",
    );
    expect(lire("CHANGEMENT_FORMULE", "participant participant-essai-1 : SIMPLE -> ROTARACT"))
      .toMatch(/^Participant Exemple Zoé : .+ → .+/);
    expect(
      lire("PAIEMENT_REVERIFIE", "paiement paiement-essai-1 : état lu EN_COURS, paiement INITIE"),
    ).toBe("Paiement 1 : état lu en cours, paiement initié");
    // Motif saisi à la main : laissé tel quel.
    expect(lire("INSCRIPTION_ANNULEE", "doublon MTN SIMPLE")).toBe("Doublon MTN SIMPLE");
    expect(lire("PAIEMENT_REFUSE", "")).toBeNull();
  });
});
