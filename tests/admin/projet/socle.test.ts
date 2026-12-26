import { describe, expect, it } from "vitest";

import {
  AIDE_FICHIER,
  messageEnvoi,
  refusFichier,
  tailleLisible,
  urlEnvoi,
} from "@/components/admin/projet/socle/fichiers";
import {
  finDeSemaine,
  jourAvecSemaine,
  jourEnLettres,
  joursDeRetard,
  listerNoms,
  periodeDe,
  texteEcheance,
  texteRetard,
} from "@/components/admin/projet/socle/formats";
import { PARAMETRES_PROJET } from "@/components/admin/projet/socle/retour";
import { cheminRetour } from "@/components/admin/url";

const plat = (texte: string | null) => texte?.replace(/\u00A0/g, " ");
// Un vendredi.
const JOUR = "2027-01-01";

describe("dates et échéances", () => {
  it("écrit les jours en toutes lettres", () => {
    expect(plat(jourEnLettres("2027-03-01"))).toBe("1er mars 2027");
    expect(plat(jourAvecSemaine(JOUR))).toBe("vendredi 1er janvier 2027");
  });

  it("dit l’échéance", () => {
    expect(texteEcheance(null, JOUR)).toBe("Sans échéance");
    expect(texteEcheance(JOUR, JOUR)).toBe("Échéance aujourd’hui");
    expect(texteEcheance("2027-01-02", JOUR)).toBe("Échéance demain");
    expect(plat(texteEcheance("2027-01-05", JOUR))).toBe("Échéance le mardi 5 janvier 2027");
  });

  it("compte le retard à partir du lendemain", () => {
    expect(joursDeRetard(JOUR, JOUR)).toBe(0);
    expect(texteRetard(null, JOUR)).toBeNull();
    expect(plat(texteRetard("2026-12-31", JOUR))).toBe("En retard de 1 jour");
    expect(plat(texteRetard("2026-12-25", JOUR))).toBe("En retard de 7 jours");
  });

  it("arrête la semaine au dimanche inclus", () => {
    expect(finDeSemaine(JOUR)).toBe("2027-01-03");
    expect(finDeSemaine("2027-01-03")).toBe("2027-01-03");
    expect(finDeSemaine("2027-01-04")).toBe("2027-01-10");
    expect(periodeDe("2026-12-31", JOUR)).toBe("retard");
    expect(periodeDe(JOUR, JOUR)).toBe("semaine");
    expect(periodeDe("2027-01-03", JOUR)).toBe("semaine");
    expect(periodeDe("2027-01-04", JOUR)).toBe("ensuite");
    expect(periodeDe(null, JOUR)).toBe("sans");
  });

  it("abrège une liste de noms", () => {
    expect(listerNoms([])).toBe("");
    expect(listerNoms(["A", "B", "C"])).toBe("A, B et C");
    expect(plat(listerNoms(["A", "B", "C", "D"], 2))).toBe("A, B et 2 autres");
  });
});

describe("page de retour", () => {
  const retourProjet = (valeur: unknown) => cheminRetour(valeur, PARAMETRES_PROJET);

  it("reste dans l’espace du comité", () => {
    for (const valeur of [
      null,
      "https://exemple.test/admin",
      "//exemple.test",
      "/administration",
    ]) {
      expect(retourProjet(valeur)).toBe("/admin");
    }
  });

  it("ne conserve que les paramètres à valeurs fermées", () => {
    expect(
      retourProjet(
        "/admin/projet/activites?vue=calendrier&mois=2027-03&page=2&texte=nom&colonne=EN_COURS#x",
      ),
    ).toBe("/admin/projet/activites?page=2&mois=2027-03&colonne=EN_COURS&vue=calendrier");
    expect(retourProjet("/admin/projet?filtre=a%20b&page=1")).toBe("/admin/projet");
  });

  it("garde les réglages du calendrier et du tableau", () => {
    for (const adresse of [
      "/admin/projet/activites/calendrier?mois=2027-03&semaine=2027-03-01",
      "/admin/projet/activites/tableau?groupe=commission&colonne=EN_COURS",
      "/admin/notifications?filtre=non-lues",
    ]) {
      expect(retourProjet(adresse)).toBe(adresse);
    }
  });
});

describe("pièces jointes", () => {
  it("contrôle le fichier avant l’envoi", () => {
    expect(refusFichier(undefined)).toBe("Choisissez un fichier.");
    expect(refusFichier({ name: "page.html", size: 10 })).toContain("pas accepté");
    expect(refusFichier({ name: "a.pdf", size: 0 })).toContain("vide");
    expect(refusFichier({ name: "a.pdf", size: 10 * 1024 * 1024 + 1 })).toContain("10 Mo");
    expect(refusFichier({ name: "a.PDF", size: 10 * 1024 * 1024 })).toBeNull();
    expect(plat(AIDE_FICHIER)).toContain("10 Mo au plus");
  });

  it("explique chaque refus du serveur", () => {
    for (const code of [400, 401, 403, 404, 413, 415, 500]) {
      expect(messageEnvoi(code, null).length).toBeGreaterThan(10);
    }
    expect(messageEnvoi(403, { erreurs: { _global: ["L'envoi"] } })).toBe("L’envoi");
    expect(messageEnvoi(401, { erreurs: { _global: ["Accès refusé."] } })).toContain("session");
  });

  it("écrit la taille et l’adresse d’envoi", () => {
    expect(plat(tailleLisible(500))).toBe("500 octets");
    expect(plat(tailleLisible(320 * 1024))).toBe("320 Ko");
    expect(plat(tailleLisible(2.4 * 1024 * 1024))).toBe("2,4 Mo");
    expect(urlEnvoi({ compteRenduId: "abc" })).toBe("/api/projet/pieces-jointes?compteRenduId=abc");
  });
});
