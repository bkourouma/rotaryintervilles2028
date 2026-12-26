import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CLE_CLUB,
  clubMemorise,
  envoyerClub,
  MESSAGE_CONSENTEMENT,
  restaurerSaisie,
  saisieVierge,
  sauvegarderSaisie,
  validerClub,
  versEntree,
  type SaisieClub,
} from "@/components/inscription/club/etat";
import { MESSAGE_RESEAU } from "@/components/inscription/commun/appel";
import { memoriserCreation, memoriserDossier } from "@/components/inscription/commun/memoire";

const valide: SaisieClub = {
  nomClub: "Club Exemple",
  ville: "Ville Exemple",
  nom: "Testeur",
  prenoms: "Exemple",
  fonction: "Secrétaire",
  email: " Testeur@Example.test ",
  telephone: "07 00 00 00 00",
  nombreDelegues: "",
  consentement: true,
  accordInformation: false,
};

const creation = async () => ({
  ok: true as const,
  reference: "CLB-TEST2345",
  montantFcfa: 200_000,
  statut: "EN_ATTENTE_PAIEMENT" as const,
});

let valeurs: Map<string, string>;

beforeEach(() => {
  valeurs = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (cle: string) => valeurs.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => void valeurs.set(cle, valeur),
    removeItem: (cle: string) => void valeurs.delete(cle),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("saisie du club", () => {
  it("survit à un rechargement", () => {
    sauvegarderSaisie(valide);
    expect(restaurerSaisie()).toEqual(valide);
  });

  it("repart à vide si la mémoire est corrompue", () => {
    valeurs.set(CLE_CLUB, "{pas du JSON");
    expect(restaurerSaisie()).toEqual(saisieVierge());
    valeurs.set(CLE_CLUB, JSON.stringify({ nomClub: 4, consentement: "oui" }));
    expect(restaurerSaisie()).toEqual(saisieVierge());
  });

  it("transmet et garde l’accord du contact, « non » par défaut", () => {
    expect(saisieVierge().accordInformation).toBe(false);
    expect(versEntree(valide).contact.accordInformation).toBe(false);
    expect(versEntree({ ...valide, accordInformation: true }).contact.accordInformation).toBe(true);
    sauvegarderSaisie({ ...valide, accordInformation: true });
    expect(restaurerSaisie().accordInformation).toBe(true);
    valeurs.set(CLE_CLUB, JSON.stringify({ accordInformation: "oui" }));
    expect(restaurerSaisie().accordInformation).toBe(false);
  });

  it("n’envoie ni montant ni consentement", () => {
    expect(Object.keys(versEntree(valide))).toEqual([
      "nomClub",
      "ville",
      "contact",
      "nombreDelegues",
    ]);
  });
});

describe("validation", () => {
  it("accepte un numéro d’un autre pays et les délégués absents", () => {
    expect(validerClub(valide)).toEqual({});
    expect(validerClub({ ...valide, telephone: "+33 6 00 00 00 00" })).toEqual({});
  });

  it("place chaque erreur sur son champ, consentement compris", () => {
    const erreurs = validerClub({ ...saisieVierge(), nombreDelegues: "abc" });
    expect(Object.keys(erreurs).sort()).toEqual(
      [
        "consentement",
        "contact.email",
        "contact.fonction",
        "contact.nom",
        "contact.prenoms",
        "contact.telephone",
        "nomClub",
        "nombreDelegues",
        "ville",
      ].sort(),
    );
    expect(erreurs.consentement).toEqual([MESSAGE_CONSENTEMENT]);
  });
});

describe("envoi", () => {
  it("n’appelle pas le serveur si la saisie est invalide", async () => {
    const creer = vi.fn(creation);
    const envoi = await envoyerClub({ ...valide, consentement: false }, creer);
    expect(envoi.type).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
  });

  it("mémorise le dossier et efface la saisie après création", async () => {
    sauvegarderSaisie(valide);
    const envoi = await envoyerClub(valide, creation);
    expect(envoi.type).toBe("cree");
    expect(valeurs.has(CLE_CLUB)).toBe(false);
    expect(clubMemorise()).toEqual({
      genre: "club",
      reference: "CLB-TEST2345",
      email: "testeur@example.test",
      montantFcfa: 200_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
  });

  it("garde la saisie et range les erreurs du serveur", async () => {
    sauvegarderSaisie(valide);
    const envoi = await envoyerClub(valide, async () => ({
      ok: false,
      erreurs: { "contact.email": ["Adresse refusée."], autre: ["Trop de demandes."] },
    }));
    expect(envoi).toEqual({
      type: "erreur",
      erreurs: { "contact.email": ["Adresse refusée."], _global: ["Trop de demandes."] },
    });
    expect(valeurs.has(CLE_CLUB)).toBe(true);
    expect(clubMemorise()).toBeNull();
  });

  it("annonce un réseau coupé", async () => {
    const envoi = await envoyerClub(valide, async () => {
      throw new Error("hors ligne");
    });
    expect(envoi).toEqual({ type: "erreur", erreurs: { _global: [MESSAGE_RESEAU] } });
  });

  it("ne reprend pas un club seulement consulté", () => {
    memoriserDossier({
      genre: "club",
      reference: "CLB-TEST2345",
      email: "testeur@example.test",
      montantFcfa: 200_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    expect(clubMemorise()).toBeNull();
  });

  it("ignore un dossier de participant créé", () => {
    memoriserCreation({
      genre: "dossier",
      reference: "DAL-TEST2345",
      email: "testeur@example.test",
      montantFcfa: 70_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    expect(clubMemorise()).toBeNull();
  });
});
