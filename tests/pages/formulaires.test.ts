import { viderBase } from "../server/helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { envoyerContact, envoyerPartenariat } from "@/components/pages/formulaire/actions";
import { creerAntiDoublon, DUREE_DOUBLON_MS } from "@/components/pages/formulaire/antiDoublon";
import {
  CHAMPS_CONTACT,
  CHAMPS_PARTENARIAT,
  lireChamps,
} from "@/components/pages/formulaire/conversion";
import { ETAT_INITIAL } from "@/components/pages/formulaire/etat";
import {
  cocherFormat,
  formatConnu,
  formatDuLien,
  lienFormat,
} from "@/components/pages/partenaires/format";
import { formatsPartenariat } from "@/content/partenariat";
import { db } from "@/server/db";
import { reinitialiserDebit } from "@/server/debit";
import type { Resultat } from "@/server/types";
import { FORMATS_INTERET } from "@/server/validation/constantes";

beforeEach(async () => {
  reinitialiserDebit();
  await viderBase();
});
afterEach(() => {
  vi.useRealTimers();
});

function formulaire(valeurs: Record<string, string>): FormData {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(valeurs)) donnees.append(cle, valeur);
  return donnees;
}

// Le texte diffère d’un test à l’autre : la mémoire des doublons est celle du module.
const contact = (message: string) => ({
  nom: "Essai",
  prenoms: "Visiteur Fictif",
  email: "visiteur@example.org",
  telephone: "",
  sujet: "Question fictive",
  message,
});

const partenariat = (message: string) => ({
  organisation: "Organisation Fictive",
  nomContact: "Contact Fictif",
  fonction: "",
  email: "contact@example.org",
  telephone: "0700000004",
  formatInteret: "TABLE_HONNEUR",
  message,
});

describe("conversion du FormData", () => {
  it("ne garde que les champs attendus, en texte", () => {
    const donnees = formulaire({ nom: "Essai", statut: "PAYE", $ACTION_KEY: "x" });
    donnees.append("sujet", new Blob(["fichier"]));
    expect(lireChamps(donnees, CHAMPS_CONTACT)).toEqual({ nom: "Essai" });
  });

  it("ramène les fins de ligne à un seul caractère", () => {
    const donnees = formulaire({ message: "un\r\ndeux\rtrois" });
    expect(lireChamps(donnees, CHAMPS_PARTENARIAT)).toEqual({ message: "un\ndeux\ntrois" });
  });

  it("propose exactement les formats acceptés par le serveur", () => {
    expect(formatsPartenariat.map((format) => format.code)).toEqual([...FORMATS_INTERET]);
  });
});

describe("présélection du format de partenariat", () => {
  it("reprend un code connu, depuis l’adresse comme depuis le lien", () => {
    for (const { code } of formatsPartenariat) {
      expect(formatConnu(code)).toBe(code);
      expect(formatDuLien(lienFormat(code))).toBe(code);
    }
  });

  it("ignore une valeur inconnue, répétée ou absente, et les autres liens", () => {
    for (const valeur of ["INCONNU", "table_honneur", "", ["TABLE_HONNEUR"], undefined, null]) {
      expect(formatConnu(valeur)).toBeUndefined();
    }
    for (const href of [
      "/partenaires#demande",
      "/partenaires?format=INCONNU#demande",
      "/contact?format=TABLE_HONNEUR",
      "#formats",
    ]) {
      expect(formatDuLien(href)).toBeUndefined();
    }
  });

  it("recoche le format à chaque clic, après un autre choix", () => {
    const table = { value: "TABLE_HONNEUR", checked: false };
    const autre = { value: "AUTRE", checked: false };
    cocherFormat([table, autre], "TABLE_HONNEUR");
    expect(table.checked).toBe(true);
    // Le visiteur coche « Autre » : le navigateur décoche alors la table.
    table.checked = false;
    autre.checked = true;
    cocherFormat([table, autre], "TABLE_HONNEUR");
    expect(table.checked).toBe(true);
  });
});

describe("anti-double-envoi", () => {
  const succes = () => vi.fn(async (): Promise<Resultat> => ({ ok: true }));
  const entree = { message: "fictif" };

  it("partage le résultat de deux demandes simultanées", async () => {
    const unique = creerAntiDoublon();
    const envoyer = succes();
    await Promise.all([unique("contact", entree, envoyer), unique("contact", entree, envoyer)]);
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("rejoue après deux minutes, ou pour une saisie ou un formulaire différent", async () => {
    vi.useFakeTimers();
    const unique = creerAntiDoublon();
    const envoyer = succes();
    await unique("contact", entree, envoyer);
    await unique("partenariat", entree, envoyer);
    await unique("contact", { message: "autre" }, envoyer);
    vi.advanceTimersByTime(DUREE_DOUBLON_MS - 1);
    await unique("contact", entree, envoyer);
    expect(envoyer).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1);
    await unique("contact", entree, envoyer);
    expect(envoyer).toHaveBeenCalledTimes(4);
  });

  it("ne mémorise ni un refus ni une exception", async () => {
    const unique = creerAntiDoublon();
    const refus = vi.fn(async (): Promise<Resultat> => ({ ok: false, erreurs: {} }));
    await unique("contact", entree, refus);
    await unique("contact", entree, refus);
    expect(refus).toHaveBeenCalledTimes(2);
    await expect(
      unique("partenariat", entree, async () => Promise.reject(new Error("panne"))),
    ).rejects.toThrow("panne");
    await expect(unique("partenariat", entree, succes())).resolves.toEqual({ ok: true });
  });
});

describe("actions des formulaires", () => {
  it("enregistre un seul message pour deux envois identiques", async () => {
    const donnees = formulaire({ ...contact("Message fictif envoyé deux fois."), siteWeb: "" });
    const etats = await Promise.all([
      envoyerContact(ETAT_INITIAL, donnees),
      envoyerContact(ETAT_INITIAL, donnees),
    ]);
    expect(etats.map((etat) => etat.statut)).toEqual(["succes", "succes"]);
    expect(await db.contactMessage.count()).toBe(1);
  });

  it("enregistre une demande de partenariat", async () => {
    const etat = await envoyerPartenariat(
      ETAT_INITIAL,
      formulaire(partenariat("Demande fictive à enregistrer.")),
    );
    expect(etat).toEqual({ statut: "succes", erreurs: {}, valeurs: {}, essai: 1 });
    await expect(db.partnerRequest.findMany()).resolves.toMatchObject([
      { formatInteret: "TABLE_HONNEUR", telephone: "+2250700000004", fonction: null },
    ]);
  });

  it("rend les erreurs par champ et conserve la saisie", async () => {
    const saisie = { ...contact("court"), email: "a@b" };
    const etat = await envoyerContact({ ...ETAT_INITIAL, essai: 2 }, formulaire(saisie));
    expect(etat).toMatchObject({ statut: "erreur", essai: 3, valeurs: saisie });
    expect(Object.keys(etat.erreurs).sort()).toEqual(["email", "message"]);
    expect(await db.contactMessage.count()).toBe(0);
  });

  it("n’enregistre rien quand le pot de miel est rempli", async () => {
    const etat = await envoyerPartenariat(
      ETAT_INITIAL,
      formulaire({ ...partenariat("Demande fictive d’un robot."), siteWeb: "example.org" }),
    );
    expect(etat.statut).toBe("succes");
    expect(await db.partnerRequest.count()).toBe(0);
  });
});
