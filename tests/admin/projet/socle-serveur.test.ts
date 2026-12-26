import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CarteActivite, ListeActivites } from "@/components/admin/projet/socle/CarteActivite";
import { ChangerStatut } from "@/components/admin/projet/socle/ChangerStatut";
import { conclureProjet } from "@/components/admin/projet/socle/conclure";
import { statutsPermis } from "@/components/admin/projet/socle/droits";
import { lireOuRefuser } from "@/components/admin/projet/socle/lecture";
import { MarqueStatutJalon } from "@/components/admin/projet/socle/Marques";
import { consommerTemoinProjet } from "@/components/admin/projet/socle/temoin";
import { compteConnecte } from "@/server/auth/garde";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import type { ResumeActivite } from "@/server/projet/lectures/vues";
import type { Profil } from "@/server/projet/profil";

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
vi.mock("@/components/admin/projet/socle/soumissionsStatut", () => ({ soumettreStatut: vi.fn() }));

const activite: ResumeActivite = {
  id: "act1",
  titre: "Activité d’essai",
  commission: "transport",
  nomCommission: "Transport",
  statut: "BLOQUEE",
  motifBlocage: "Devis attendu",
  priorite: "CRITIQUE",
  avancement: 40,
  dateDebut: null,
  echeance: "2027-01-01",
  enRetard: true,
  responsable: { id: "r", nom: "Personne Fictive 1" },
  participants: [{ id: "p", nom: "Personne Fictive 2" }],
  etiquettes: [],
  sousTaches: { faites: 1, total: 3 },
};

const profil = (id: string, role: "RESPONSABLE" | "MEMBRE"): Profil => ({
  id,
  nom: id,
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  appartenances: [{ commission: "transport", role }],
});

describe("statuts permis", () => {
  it("laisse le responsable tout faire, l’affecté sans clore, les autres rien", () => {
    expect(statutsPermis(profil("x", "RESPONSABLE"), activite)).toEqual([
      "A_FAIRE",
      "EN_COURS",
      "TERMINEE",
      "ANNULEE",
    ]);
    expect(statutsPermis(profil("p", "MEMBRE"), activite)).toEqual(["A_FAIRE", "EN_COURS"]);
    expect(statutsPermis(profil("x", "MEMBRE"), activite)).toEqual([]);
    expect(statutsPermis(null, activite)).toEqual([]);
  });
});

describe("rendu", () => {
  const html = renderToStaticMarkup(
    createElement(CarteActivite, { activite, jour: "2027-01-03" }),
  ).replace(/\u00A0|&nbsp;/g, " ");

  it("montre le retard, le blocage, la priorité et l’avancement", () => {
    expect(html).toContain('href="/admin/projet/activites/act1"');
    for (const texte of ["En retard de 2 jours", "Bloquée", "Priorité critique", "Devis attendu"]) {
      expect(html).toContain(texte);
    }
    expect(html).toContain('value="40"');
    expect(html).toContain("1 sur 3");
  });

  it("ne dit pas en retard une activité close, ni ne rend une liste vide", () => {
    const close = createElement(CarteActivite, {
      activite: { ...activite, statut: "TERMINEE" },
      jour: "2027-01-03",
    });
    expect(renderToStaticMarkup(close)).not.toContain("En retard");
    const vide = createElement(ListeActivites, { activites: [], jour: "2027-01-03" });
    expect(renderToStaticMarkup(vide)).toBe("");
  });

  it("ne propose que les statuts permis, et rien sans eux", () => {
    const rendre = (permis: ResumeActivite["statut"][]) =>
      renderToStaticMarkup(
        createElement(ChangerStatut, { activite, permis, retour: "/admin/projet" }),
      );
    expect(rendre([])).toBe("");
    const rendu = rendre(["EN_COURS"]);
    expect(rendu).toContain('value="EN_COURS"');
    expect(rendu).not.toContain('value="TERMINEE"');
    expect(rendu).not.toContain("motifBlocage");
  });

  it("signale un jalon dépassé", () => {
    const rendu = createElement(MarqueStatutJalon, { statut: "A_VENIR", depasse: true });
    expect(renderToStaticMarkup(rendu)).toContain("Dépassé");
  });
});

describe("conclusion", () => {
  beforeEach(() => {
    boite.cookies.clear();
    vi.mocked(compteConnecte).mockResolvedValue({ acteur: "compte1" } as never);
  });

  it("revient à la page et annonce une seule fois", async () => {
    const formulaire = new FormData();
    formulaire.set("retour", "/admin/projet/activites?page=2");
    await expect(conclureProjet({ ok: true }, formulaire, "activite-creee")).rejects.toThrow(
      "redirection /admin/projet/activites?page=2",
    );
    expect((await consommerTemoinProjet("compte1"))?.code).toBe("activite-creee");
    expect(await consommerTemoinProjet("compte1")).toBeNull();
  });

  it("rend les saisies multiples après un refus", async () => {
    const formulaire = new FormData();
    formulaire.append("participantIds", "a");
    formulaire.append("participantIds", "b");
    const etat = await conclureProjet(
      { ok: false, erreurs: { titre: ["Titre requis."] } },
      formulaire,
      "activite-creee",
      ["participantIds", "titre"],
    );
    expect(etat.listes).toEqual({ participantIds: ["a", "b"], titre: [] });
    expect(etat.valeurs).toEqual({ participantIds: "a" });
  });
});

describe("lecture", () => {
  const refus = (message: string) => ({ ok: false as const, erreurs: { _global: [message] } });

  it("distingue réussite, refus, objet introuvable, session coupée et panne", () => {
    expect(lireOuRefuser({ ok: true }).acces).toBe("ok");
    expect(lireOuRefuser(refus(DROITS_INSUFFISANTS)).acces).toBe("refuse");
    expect(lireOuRefuser(refus("Activité introuvable.")).acces).toBe("introuvable");
    expect(() => lireOuRefuser(refus("Accès refusé."))).toThrow("redirection /admin/connexion");
    expect(() => lireOuRefuser(refus("Panne."))).toThrow("Lecture refusée");
  });
});
