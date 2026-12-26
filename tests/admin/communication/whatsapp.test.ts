import { afterEach, describe, expect, it, vi } from "vitest";

import {
  adresseEcran,
  decouperFile,
  etatFerme,
  progressionDe,
  raisonSortie,
  reprendreApres,
  suivanteDans,
} from "@/components/admin/communication/whatsapp/file";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import type { StatutCampagne } from "@/server/communication/constantes";

const lignes = (...ids: string[]) => ids.map((id) => ({ id }));

describe("adresse de l’écran", () => {
  it("ne porte que des identifiants techniques", () => {
    expect(adresseEcran("c1")).toBe("/admin/communication/c1/whatsapp");
    expect(adresseEcran("c1", { personne: "d2" })).toBe(
      "/admin/communication/c1/whatsapp?personne=d2",
    );
  });

  it("garde la page 1, sinon la liste revient à la personne affichée", () => {
    expect(adresseEcran("c1", { personne: "d2", page: 1 })).toContain("personne=d2&page=1");
  });
});

describe("ordre de la file", () => {
  it("passe à la suivante, puis revient au début", () => {
    const file = lignes("a", "b", "c");
    expect(suivanteDans(file, "a")).toBe("b");
    expect(suivanteDans(file, "c")).toBe("a");
  });

  it("ne propose personne quand il n’en reste qu’une, ou aucune", () => {
    expect(suivanteDans(lignes("a"), "a")).toBeNull();
    expect(suivanteDans([], "a")).toBeNull();
  });

  it("reprend après une ligne sortie de la file, sans proposer une ligne traitée", () => {
    const toutes = [
      { id: "a", statut: "A_ENVOYER" },
      { id: "b", statut: "ECARTE" },
      { id: "c", statut: "MARQUE_ENVOYE" },
      { id: "d", statut: "A_ENVOYER" },
    ] as const;
    expect(reprendreApres(toutes, "b")).toBe("d");
    expect(reprendreApres(toutes, "d")).toBe("a");
    expect(reprendreApres(toutes.slice(1, 3), "b")).toBeNull();
  });
});

describe("pages de la file", () => {
  const file = lignes(...Array.from({ length: 60 }, (_, i) => `p${i + 1}`));

  it("s’ouvre sur la page de la personne affichée", () => {
    const lue = decouperFile(file, { personne: "p30" });
    expect(lue).toMatchObject({ page: 2, pages: 3 });
    expect(lue.lignes).toHaveLength(25);
    expect(lue.lignes[0].id).toBe("p26");
  });

  it("suit la page demandée, ramenée à une page qui existe", () => {
    expect(decouperFile(file, { personne: "p30", page: 1 }).lignes[0].id).toBe("p1");
    expect(decouperFile(file, { page: 99 })).toMatchObject({ page: 3 });
    expect(decouperFile([], {})).toEqual({ lignes: [], page: 1, pages: 0 });
  });
});

describe("progression", () => {
  it("compte les messages marqués, sans les personnes écartées", () => {
    expect(progressionDe({ MARQUE_ENVOYE: 12, A_ENVOYER: 28, ECARTE: 5 })).toEqual({
      faits: 12,
      total: 40,
      phrase: "12\u00A0messages marqués comme envoyés sur\u00A040",
    });
    expect(progressionDe({ A_ENVOYER: 3 }).phrase).toBe(
      "0\u00A0message marqué comme envoyé sur\u00A03",
    );
  });
});

describe("raison d’une ligne sortie", () => {
  const ecartee = (motifEcart: "DESABONNE" | "DONNEE_MANQUANTE" | "DOUBLON") =>
    raisonSortie({ statut: "ECARTE", motifEcart, envoyeLe: null });

  it("reprend les phrases du moteur", () => {
    expect(ecartee("DESABONNE")).toBe(MESSAGES_CAMPAGNE.DESABONNE);
    expect(ecartee("DONNEE_MANQUANTE")).toBe(MESSAGES_CAMPAGNE.PAIEMENT_PLUS_ATTENDU);
    expect(ecartee("DOUBLON")).toContain("Doublon");
  });

  it("date un message déjà marqué", () => {
    const envoyeLe = new Date("2027-03-03T14:05:00Z");
    expect(raisonSortie({ statut: "MARQUE_ENVOYE", motifEcart: null, envoyeLe })).toContain(
      "3\u00A0mars 2027",
    );
  });
});

describe("campagnes sans file ouverte", () => {
  const campagne = (statut: StatutCampagne, surcharges = {}) => ({
    id: "c1",
    canal: "WHATSAPP" as const,
    modeWhatsApp: "LIEN" as const,
    statut,
    planifieeLe: null,
    parStatut: {},
    ...surcharges,
  });

  it("laisse passer la seule campagne par lien en cours", () => {
    expect(etatFerme(campagne("EN_COURS"))).toBeNull();
    expect(etatFerme(campagne("EN_COURS", { modeWhatsApp: "API" }))?.titre).toBe(
      "Pas d’envoi par lien",
    );
    expect(
      etatFerme(campagne("EN_COURS", { canal: "EMAIL", modeWhatsApp: null }))?.titre,
    ).toBe("Pas d’envoi par lien");
  });

  it("dit l’état et la suite", () => {
    expect(etatFerme(campagne("BROUILLON"))?.action?.href).toBe(
      "/admin/communication/nouveau?brouillon=c1",
    );
    const planifieeLe = new Date("2027-03-03T14:05:00Z");
    expect(etatFerme(campagne("PLANIFIEE", { planifieeLe }))?.texte).toContain(
      "14\u00A0h\u00A005",
    );
    const parStatut = { MARQUE_ENVOYE: 3, ANNULE: 1, ECARTE: 2 };
    expect(etatFerme(campagne("ANNULEE", { parStatut }))?.texte).toBe(
      "N’envoyez plus ce message. 3\u00A0messages ont été marqués comme envoyés avant l’annulation. 1\u00A0message n’a pas été envoyé.",
    );
    expect(etatFerme(campagne("TERMINEE", { parStatut }))?.texte).toContain(
      "2\u00A0personnes écartées",
    );
  });
});

describe("ouverture, côté navigateur", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const charger = () => import("@/components/admin/communication/whatsapp/ouverture");

  it("retrouve la personne ouverte après un rechargement de la page", async () => {
    const stockage = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (cle: string) => stockage.get(cle) ?? null,
      setItem: (cle: string, valeur: string) => stockage.set(cle, valeur),
    });
    const avant = await charger();
    expect(avant.derniereOuverture()).toBeNull();
    const prevenir = vi.fn();
    avant.suivreOuverture(prevenir);
    avant.noterOuverture("d1");
    expect(prevenir).toHaveBeenCalledOnce();
    // Rien d’autre que l’identifiant technique.
    expect([...stockage.values()]).toEqual(["d1"]);

    vi.resetModules();
    expect((await charger()).derniereOuverture()).toBe("d1");
  });

  it("fonctionne sans stockage", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    const { derniereOuverture, noterOuverture } = await charger();
    expect(derniereOuverture()).toBeNull();
    noterOuverture("d1");
    expect(derniereOuverture()).toBe("d1");
  });

  it("périme un lien au départ et reconnaît une page déjà montrée", async () => {
    const { dejaMontre, estPerime, perimer, suivreOuverture } = await charger();
    expect(dejaMontre(5)).toBe(false);
    // « Retour » rejoue la même préparation.
    expect(dejaMontre(5)).toBe(true);
    const prevenir = vi.fn();
    suivreOuverture(prevenir);
    perimer(5);
    expect(prevenir).toHaveBeenCalledOnce();
    expect(estPerime(5)).toBe(true);
    expect(estPerime(6)).toBe(false);
  });

  it("relit à chaque retour : onglet, fenêtre, page restaurée, réseau", async () => {
    const { suivreRetour } = await charger();
    const fenetre = new EventTarget();
    const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const partir = vi.fn();
    const revenir = vi.fn();
    const cesser = suivreRetour(partir, revenir, fenetre, page);
    const voir = (etat: string) => {
      page.visibilityState = etat;
      page.dispatchEvent(new Event("visibilitychange"));
    };
    voir("hidden");
    expect(partir).toHaveBeenCalledOnce();
    // Caché, rien ne relit.
    fenetre.dispatchEvent(new Event("focus"));
    expect(revenir).not.toHaveBeenCalled();
    voir("visible");
    for (const nom of ["focus", "pageshow", "online"]) fenetre.dispatchEvent(new Event(nom));
    expect(revenir).toHaveBeenCalledTimes(4);
    cesser();
    voir("visible");
    fenetre.dispatchEvent(new Event("focus"));
    expect(revenir).toHaveBeenCalledTimes(4);
  });
});
