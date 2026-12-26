// Logique d’affichage des écrans des entreprises sponsors. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { composerColonnes, colonneOuverte } from "@/components/admin/sponsors/entreprises/etapes";
import {
  decrireFiltres,
  ecrireFiltres,
  nettoyerFiltres,
  relireFiltres,
  sansEtape,
} from "@/components/admin/sponsors/entreprises/memoire";
import {
  fichierChoisi,
  MESSAGES_IMPORT,
  refusImport,
  TAILLE_MAX_IMPORT,
} from "@/components/admin/sponsors/entreprises/saisie";
import { lireCsv } from "@/server/projet/budget/csv";
import { ETAPES_SPONSOR } from "@/server/sponsors/constantes";
import { COLONNES_IMPORT } from "@/server/sponsors/entreprises/import";
import { filtresExportSchema } from "@/server/sponsors/validation/entreprises";

const session = vi.hoisted(() => ({
  profil: null as null | { id: string; role: string; actif: boolean; sponsoring: boolean },
}));
vi.mock("@/server/db", () => ({ db: {} }));
vi.mock("@/server/sponsors/action", () => ({
  profilSponsoringConnecte: async () => session.profil,
}));

const profil = (sponsoring: boolean) => ({
  id: "compte-a",
  role: "MEMBRE",
  actif: true,
  sponsoring,
});

describe("filtres en cookie", () => {
  const filtres = nettoyerFiltres({
    recherche: "  Société   Fictive  ",
    etape: "CONTACTE",
    format: "STAND_VILLAGE",
    porteurId: "compte-b",
    secteur: "Banque",
    relanceDue: "oui",
    vue: "etapes",
  });

  it("garde les seuls filtres connus, nettoyés", () => {
    expect(filtres).toEqual({
      recherche: "Société Fictive",
      etape: "CONTACTE",
      format: "STAND_VILLAGE",
      porteurId: "compte-b",
      secteur: "Banque",
      relanceDue: true,
    });
    expect(filtresExportSchema.safeParse(filtres).success).toBe(true);
  });

  it("ignore les valeurs que le moteur refuserait", () => {
    const abimes = { etape: "X", format: "Y", porteurId: "a b", secteur: "a", recherche: "  " };
    expect(nettoyerFiltres(abimes)).toEqual({});
  });

  it("ne se relit que par le compte qui les a posés", () => {
    const valeur = ecrireFiltres("compte-a", filtres);
    expect(relireFiltres("compte-a", valeur)).toEqual(filtres);
    expect(relireFiltres("compte-b", valeur)).toEqual({});
    expect(relireFiltres("compte-a", "{abîmé")).toEqual({});
  });

  it("redit les filtres actifs, sans celui de l’étape sur le tableau", () => {
    const porteurs = [{ id: "compte-b", nom: "Personne Fictive" }];
    expect(decrireFiltres(filtres, porteurs)).toHaveLength(6);
    expect(decrireFiltres(sansEtape(filtres), porteurs).join()).not.toContain("étape");
  });
});

describe("regroupement par étape", () => {
  const pages = ETAPES_SPONSOR.map((etape) =>
    etape === "EN_NEGOCIATION" ? { elements: ["a", "b"], total: 140 } : { elements: [], total: 0 },
  );
  const colonnes = composerColonnes(pages);

  it("donne une colonne par étape, avec le total du moteur", () => {
    expect(colonnes.map(({ etape }) => etape)).toEqual([...ETAPES_SPONSOR]);
    expect(colonnes[3]).toMatchObject({ total: 140, entreprises: ["a", "b"] });
  });

  it("ouvre la colonne demandée, sinon la première occupée", () => {
    expect(colonneOuverte(colonnes, "REFUSE")).toBe("REFUSE");
    expect(colonneOuverte(colonnes, undefined)).toBe("EN_NEGOCIATION");
    expect(colonneOuverte(composerColonnes([]), undefined)).toBe("IDENTIFIE");
  });
});

describe("import", () => {
  it("accepte un fichier ou un texte, pas les deux ni rien", () => {
    const fichier = { name: "liste.csv", size: 10 };
    expect(refusImport(fichier, "")).toBeNull();
    expect(refusImport(null, "Société Fictive n° 1")).toBeNull();
    expect(refusImport(null, "  ")).toBe(MESSAGES_IMPORT.RIEN);
    expect(refusImport(fichier, "a")).toBe(MESSAGES_IMPORT.LES_DEUX);
    expect(refusImport({ name: "liste.xlsx", size: 10 }, "")).toBe(MESSAGES_IMPORT.PAS_CSV);
    expect(refusImport(null, "a".repeat(TAILLE_MAX_IMPORT + 1))).toBe(MESSAGES_IMPORT.TROP_GROS);
    expect(fichierChoisi(new File([], ""))).toBeNull();
  });
});

describe("modèle CSV", () => {
  let GET: () => Promise<Response>;
  beforeEach(async () => {
    ({ GET } = await import("@/app/admin/(espace)/sponsors/entreprises/importer/modele/route"));
  });

  it("ne contient que l’en-tête des 12 colonnes, avec la marque UTF-8", async () => {
    session.profil = profil(true);
    const reponse = await GET();
    const octets = new Uint8Array(await reponse.arrayBuffer());
    expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lignes = lireCsv(new TextDecoder().decode(octets));
    expect(lignes).toHaveLength(1);
    expect(lignes[0].cellules).toEqual([...COLONNES_IMPORT]);
    expect(lignes[0].cellules).toHaveLength(12);
  });

  it("est refusé à un compte non habilité (403) et sans session (401)", async () => {
    session.profil = profil(false);
    expect((await GET()).status).toBe(403);
    session.profil = null;
    expect((await GET()).status).toBe(401);
  });
});
