import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Coque } from "@/components/admin/Coque";
import type { NombresMenu } from "@/components/admin/navigation";
import { lireNombres } from "@/components/admin/pastilles";
import { listerPaiementsAVerifier } from "@/server/actions/admin";
import { listerDepenses } from "@/server/projet/actions/budget";
import { compterNotificationsNonLues } from "@/server/projet/actions/notifications";
import type { Profil } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  unstable_rethrow: () => {},
}));
vi.mock("@/components/admin/soumissionsSession", () => ({ seDeconnecter: vi.fn() }));
vi.mock("@/server/actions/admin", () => ({ listerPaiementsAVerifier: vi.fn() }));
vi.mock("@/server/projet/actions/budget", () => ({ listerDepenses: vi.fn() }));
vi.mock("@/server/projet/actions/notifications", () => ({ compterNotificationsNonLues: vi.fn() }));
vi.mock("@/server/projet/profil", () => ({ profilConnecte: vi.fn() }));

const profil = (modifs: Partial<Profil> = {}): Profil => ({
  id: "moi",
  nom: "Compte d’essai",
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  appartenances: [],
  ...modifs,
});
const refus = { ok: false as const, erreurs: { _global: ["Accès refusé."] } };

function depenses(valider: boolean[], page = 1, pages = 1) {
  const elements = valider.map((v) => ({ droits: { valider: v } }));
  return { ok: true, elements, total: elements.length, page, parPage: 100, pages } as never;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(profilConnecte).mockResolvedValue(profil({ tresorerie: true }));
  vi.mocked(listerPaiementsAVerifier).mockResolvedValue({ ok: true, total: 4 } as never);
  vi.mocked(compterNotificationsNonLues).mockResolvedValue({ ok: true, nonLues: 3 });
  vi.mocked(listerDepenses).mockResolvedValue(depenses([true, false, true]));
});

describe("lecture des pastilles", () => {
  it("ne compte que les dépenses que ce compte peut approuver", async () => {
    await expect(lireNombres()).resolves.toEqual({ aVerifier: 4, nonLues: 3, aApprouver: 2 });
    expect(listerDepenses).toHaveBeenCalledWith({ enAttente: true, page: 1, parPage: 100 });
  });

  it("parcourt toutes les pages", async () => {
    vi.mocked(listerDepenses)
      .mockResolvedValueOnce(depenses([true], 1, 2))
      .mockResolvedValueOnce(depenses([true, true], 2, 2));
    await expect(lireNombres()).resolves.toMatchObject({ aApprouver: 3 });
  });

  it.each([
    ["un administrateur", { role: "ADMINISTRATEUR" as const }],
    ["la trésorerie", { tresorerie: true }],
  ])("lit les dépenses pour %s", async (_, modifs) => {
    vi.mocked(profilConnecte).mockResolvedValue(profil(modifs));
    await lireNombres();
    expect(listerDepenses).toHaveBeenCalled();
  });

  it.each([
    ["un simple membre", profil()],
    [
      "un responsable de commission",
      profil({ appartenances: [{ commission: "finances", role: "RESPONSABLE" }] }),
    ],
    ["un compte désactivé", profil({ actif: false, tresorerie: true })],
    ["un compte sans profil", null],
  ])("ne lit aucune dépense pour %s", async (_, lu) => {
    vi.mocked(profilConnecte).mockResolvedValue(lu);
    await expect(lireNombres()).resolves.toMatchObject({ aApprouver: null });
    expect(listerDepenses).not.toHaveBeenCalled();
  });

  it("se passe de pastille sur un refus", async () => {
    vi.mocked(listerPaiementsAVerifier).mockResolvedValue(refus);
    vi.mocked(compterNotificationsNonLues).mockResolvedValue(refus);
    vi.mocked(listerDepenses).mockResolvedValue(refus);
    await expect(lireNombres()).resolves.toEqual({
      aVerifier: null,
      nonLues: null,
      aApprouver: null,
    });
  });

  it("n’échoue pas quand une lecture lève, et garde les autres", async () => {
    vi.mocked(profilConnecte).mockRejectedValue(new Error("base indisponible"));
    vi.mocked(compterNotificationsNonLues).mockRejectedValue(new Error("base indisponible"));
    await expect(lireNombres()).resolves.toEqual({
      aVerifier: 4,
      nonLues: null,
      aApprouver: null,
    });
  });
});

describe("pastilles de la coque", () => {
  const rendre = (nombres: Partial<NombresMenu>) =>
    renderToStaticMarkup(
      Coque({
        compte: { nom: "Compte d’essai", role: "MEMBRE" },
        nombres: { aVerifier: null, nonLues: null, aApprouver: null, ...nombres },
        children: "contenu",
      }),
    ).replace(/<[^>]*>/g, "");

  it.each([
    [{ nonLues: 1 }, "1 notification non lue"],
    [{ nonLues: 3 }, "3 notifications non lues"],
    [{ aApprouver: 1 }, "1 dépense à approuver"],
    [{ aApprouver: 2 }, "2 dépenses à approuver"],
    [{ aVerifier: 4 }, "4 à vérifier"],
    [{ nonLues: 120 }, "99+ notifications non lues"],
  ])("accorde le nom accessible : %o", (nombres, attendu) => {
    // `lue` ne doit pas être le début de `lues`.
    expect(rendre(nombres)).toMatch(new RegExp(`${attendu.replace("+", "\\+")}(?!s)`));
  });

  it("n’affiche rien à zéro ni sans lecture", () => {
    for (const nombres of [{}, { aVerifier: 0, nonLues: 0, aApprouver: 0 }]) {
      expect(rendre(nombres)).not.toMatch(/non lue|à approuver|à vérifier|à traiter/);
    }
  });

  it.each([
    [{ nonLues: 3, aApprouver: 2 }, "5 à traiter"],
    [{ aVerifier: 4, nonLues: 1 }, "1 à traiter"],
    [{ nonLues: 60, aApprouver: 40 }, "99+ à traiter"],
  ])("additionne sur l’onglet « Plus » les seules entrées qu’il contient : %o", (nombres, attendu) => {
    expect(rendre(nombres)).toContain(`${attendu}Plus`);
  });

  it("laisse l’onglet « Plus » nu quand seuls les paiements attendent", () => {
    expect(rendre({ aVerifier: 4, nonLues: 0 })).not.toContain("à traiter");
  });

  it("met la pastille des notifications dans la barre latérale et dans « Plus »", () => {
    expect(rendre({ nonLues: 3 }).match(/3 notifications non lues/g)).toHaveLength(2);
  });
});
