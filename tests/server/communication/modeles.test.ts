import {
  administrateur,
  habilite,
  membre,
  responsable,
  seConnecter,
  viderCommunication,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  creerModele,
  initialiserModeles,
  lireModele,
  listerModeles,
  modifierModele,
  supprimerModele,
} from "@/server/communication/actions/modeles";
import { MODELES_FOURNIS } from "@/server/communication/modeles/fournis";
import { rendreMessage, variablesInconnues } from "@/server/communication/modeles/rendu";
import type { VariablesDestinataire } from "@/server/communication/types";
import { creationModeleSchema } from "@/server/communication/validation/modeles";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderCommunication);

const VARIABLES: VariablesDestinataire = {
  prenom: "Prénom Fictif",
  nom: "Nom Fictif",
  reference: "REF-1",
  formule: null,
  montantDu: "1 000 FCFA",
  statutPaiement: null,
  club: "Club Fictif",
  lienSuivi: null,
};
const EMAIL = { canal: "EMAIL", categorie: "PRATIQUE", lienDesabonnement: null } as const;
const LIEN = "https://site.example.test/desabonnement?jeton=fictif";

const modele = {
  nom: "Modèle fictif",
  canal: "EMAIL",
  categorie: "PRATIQUE",
  objet: "Bonjour {{prenom}}",
  corps: "Référence {{ reference }}",
};

describe("rendu", () => {
  it("remplace les variables et donne les paramètres dans l'ordre", () => {
    expect(
      rendreMessage(
        { objet: "{{prenom}}", corps: "{{ reference }} puis {{nom}}" },
        VARIABLES,
        EMAIL,
      ),
    ).toEqual({
      ok: true,
      objet: "Prénom Fictif",
      texte: "REF-1 puis Nom Fictif",
      parametres: ["REF-1", "Nom Fictif"],
    });
  });

  it("signale les variables sans valeur", () => {
    expect(
      rendreMessage({ objet: "{{formule}}", corps: "{{lienSuivi}} {{formule}}" }, VARIABLES, EMAIL),
    ).toEqual({ ok: false, manquantes: ["formule", "lienSuivi"] });
  });

  it("variables inconnues citées", () => {
    expect(variablesInconnues("{{prenom}} {{ secret }} {{secret}} {{x}}")).toEqual(["secret", "x"]);
    const lu = creationModeleSchema.safeParse({ ...modele, corps: "{{secret}}" });
    expect(lu.error?.issues[0].message).toContain("{{secret}}");
    expect(creationModeleSchema.safeParse({ ...modele, corps: "{{prenom" }).success).toBe(false);
  });

  it("aucune injection d'en-tête, une seule passe, aucun HTML interprété", () => {
    const rendu = rendreMessage(
      { objet: "Salut {{prenom}}\r\nBcc: x@example.test", corps: "{{nom}} <b>{{prenom}}</b>" },
      { ...VARIABLES, prenom: "A\r\nBcc: y@example.test\u2028\u0000", nom: "{{reference}}" },
      EMAIL,
    );
    expect(rendu).toMatchObject({ ok: true });
    if (!rendu.ok) return;
    expect(rendu.objet).not.toMatch(/[\r\n\u2028\u0000]/);
    expect(rendu.texte).toBe("{{reference}} <b>A Bcc: y@example.test</b>");
    for (const objet of ["a\r\nBcc: x@example.test", "a\n", "a\u2028b"]) {
      expect(creationModeleSchema.safeParse({ ...modele, objet }).success).toBe(false);
    }
  });

  it("ajoute le lien de désabonnement aux seules informations", () => {
    const contenu = { objet: "Objet", corps: "Texte" };
    for (const canal of ["EMAIL", "WHATSAPP"] as const) {
      const options = { canal, categorie: "INFORMATION", lienDesabonnement: LIEN } as const;
      const rendu = rendreMessage(contenu, VARIABLES, options);
      expect(rendu.ok && rendu.texte.endsWith(LIEN)).toBe(true);
      const deja = rendreMessage(
        { ...contenu, corps: "{{lienDesabonnement}} fin" },
        VARIABLES,
        options,
      );
      expect(deja.ok && deja.texte).toBe(`${LIEN} fin`);
    }
    expect(
      rendreMessage(contenu, VARIABLES, { ...EMAIL, categorie: "INFORMATION" }),
    ).toEqual({ ok: false, manquantes: ["lienDesabonnement"] });
    const pratique = rendreMessage(contenu, VARIABLES, { ...EMAIL, lienDesabonnement: LIEN });
    expect(pratique.ok && pratique.texte).toBe("Texte");
  });

  it("exige l'objet d'un e-mail", () => {
    expect(creationModeleSchema.safeParse({ ...modele, objet: "" }).success).toBe(false);
    expect(
      creationModeleSchema.parse({ ...modele, canal: "WHATSAPP" }).objet,
    ).toBeNull();
  });
});

describe("longueur du corps", () => {
  it("compte 4 000 caractères après conversion des retours à la ligne", () => {
    const lire = (corps: string) =>
      creationModeleSchema.safeParse({
        nom: "Modèle fictif",
        canal: "WHATSAPP",
        categorie: "PRATIQUE",
        corps,
      });
    const limite = "a\r\n".repeat(1999) + "ab";
    expect(lire(limite).data?.corps).toHaveLength(4000);
    expect(lire(`${limite}c`).success).toBe(false);
  });
});

describe("modèles fournis", () => {
  it("sont valides et sans fait inventé", () => {
    expect(MODELES_FOURNIS).toHaveLength(8);
    for (const { origine, objet, ...fourni } of MODELES_FOURNIS) {
      const lu = creationModeleSchema.safeParse({ ...fourni, objet: objet ?? undefined });
      expect(lu.success, origine).toBe(true);
      expect(`${objet ?? ""} ${fourni.corps}`, origine).not.toMatch(/\d|Daloa/);
    }
  });

  it("créés une fois, jamais écrasés ni supprimés", async () => {
    await seConnecter(await habilite());
    const liste = await listerModeles();
    if (!liste.ok) throw new Error("Liste refusée.");
    expect(liste.modeles).toHaveLength(8);
    const [premier] = liste.modeles;
    await expect(
      modifierModele({ ...modele, id: premier.id, canal: premier.canal, corps: "Modifié." }),
    ).resolves.toEqual({ ok: true });
    await expect(initialiserModeles()).resolves.toEqual({ ok: true, crees: 0 });
    await expect(supprimerModele(premier.id)).resolves.toMatchObject({ ok: false });
    await expect(lireModele(premier.id)).resolves.toMatchObject({
      modele: { corps: "Modifié.", fourni: true },
    });
    expect(await db.modeleMessage.count()).toBe(8);
  });
});

describe("droits des actions", () => {
  it("habilités et administrateurs écrivent, avec trace", async () => {
    for (const acteur of [await habilite(), await administrateur()]) {
      await seConnecter(acteur);
      const cree = await creerModele(modele);
      if (!cree.ok) throw new Error("Création refusée.");
      await expect(modifierModele({ ...modele, id: cree.id })).resolves.toEqual({ ok: true });
      await expect(supprimerModele(cree.id)).resolves.toEqual({ ok: true });
      expect(await db.journalAudit.count({ where: { acteur: acteur.id, cible: cree.id } })).toBe(3);
    }
  });

  it("un responsable lit sans écrire ; un membre et un visiteur n'ont rien", async () => {
    await expect(listerModeles()).resolves.toMatchObject({ ok: false });
    await expect(creerModele(modele)).resolves.toMatchObject({ ok: false });

    await seConnecter(await responsable("transport"));
    await expect(listerModeles()).resolves.toMatchObject({ ok: true });
    const refus = [
      () => creerModele(modele),
      () => modifierModele({ ...modele, id: "absent" }),
      () => supprimerModele("absent"),
      () => initialiserModeles(),
    ];
    for (const action of refus) await expect(action()).resolves.toMatchObject({ ok: false });

    await seConnecter(await membre("transport"));
    await expect(listerModeles()).resolves.toMatchObject({ ok: false });
    await expect(lireModele("absent")).resolves.toMatchObject({ ok: false });
  });
});
