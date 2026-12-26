// Écrans « Modèles » : droits affichés, fonctions d’affichage, pages et actions sur une base
// d’essai.
import {
  administrateur,
  compte,
  habilite,
  profil,
  responsable,
  seConnecter,
  viderCommunication,
} from "../../server/communication/helpers";

import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageModele from "@/app/admin/(espace)/communication/modeles/[id]/page";
import PageNouveau from "@/app/admin/(espace)/communication/modeles/nouveau/page";
import PageModeles from "@/app/admin/(espace)/communication/modeles/page";
import {
  soumettreCreation,
  soumettreSuppression,
} from "@/components/admin/communication/modeles/actions";
import {
  aCompleter,
  apercuModele,
  compteur,
  droitsModeles,
  parCanal,
  saisieDeCopie,
} from "@/components/admin/communication/modeles/affichage";
import { lireFormulaireModele } from "@/components/admin/communication/modeles/formulaire";
import { db } from "@/server/db";

vi.mock("next/headers", async () =>
  (await import("../../server/communication/helpers")).enTetesSimules,
);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderCommunication);

async function rendre(page: ReactNode | Promise<ReactNode>): Promise<string> {
  const flux = await renderToReadableStream(createElement("main", null, await page));
  await flux.allReady;
  return (await new Response(flux).text()).replaceAll("<!-- -->", "");
}

const liste = () => rendre(PageModeles());
const fiche = (id: string) => rendre(PageModele({ params: Promise.resolve({ id }) }));
const nouveau = (parametres = {}) =>
  rendre(PageNouveau({ searchParams: Promise.resolve(parametres) }));

const modele = (surcharges: { origine?: string } = {}) =>
  db.modeleMessage.create({
    data: {
      nom: "Modèle fictif",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      objet: "Objet pour {{prenom}}",
      corps: "Bonjour {{prenom}}, rendez-vous [à compléter : lieu].",
      ...surcharges,
    },
  });

const formulaire = (champs: Record<string, string>) => {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
};

describe("fonctions d’affichage", () => {
  it("sépare lire, gérer et écrire", () => {
    const de = (surcharges: Parameters<typeof profil>[0]) =>
      droitsModeles(profil(surcharges));
    expect(de({})).toEqual({ lire: false, gerer: false, ecrire: false });
    expect(de({ appartenances: [{ commission: "transport", role: "RESPONSABLE" }] })).toEqual({
      lire: true,
      gerer: false,
      ecrire: true,
    });
    expect(de({ role: "ADMINISTRATEUR" })).toEqual({ lire: true, gerer: true, ecrire: true });
  });

  it("repère les passages à compléter, l’objet seulement pour un e-mail", () => {
    const texte = { objet: "[à compléter : objet]", corps: "[A completer : lieu]" };
    expect(aCompleter({ canal: "EMAIL", ...texte })).toHaveLength(2);
    expect(aCompleter({ canal: "WHATSAPP", ...texte })).toEqual(["[A completer : lieu]"]);
  });

  it("rend l’aperçu avec des valeurs fictives et ajoute le lien à une information", () => {
    const rendu = apercuModele({
      canal: "WHATSAPP",
      categorie: "INFORMATION",
      objet: null,
      corps: "Bonjour {{prenom}} {{nom}}",
    });
    expect(rendu).toMatchObject({ ok: true });
    expect(rendu.ok && rendu.texte).toContain("Prénom-Exemple NOM-EXEMPLE");
    expect(rendu.ok && rendu.texte).toContain("https://example.test/desabonnement");
  });

  it("compte, groupe par canal et nomme la copie", () => {
    expect(compteur(1, 4000)).toContain("caractère sur");
    expect(parCanal([{ canal: "WHATSAPP" as const }]).map((g) => g.canal)).toEqual([
      "WHATSAPP",
    ]);
    const long = { nom: "x".repeat(100), canal: "EMAIL", categorie: "PRATIQUE", corps: "a" };
    expect(saisieDeCopie(long as never).nom).toHaveLength(100);
  });

  it("lit le formulaire avec des sauts de ligne simples", () => {
    expect(lireFormulaireModele(formulaire({ corps: "a\r\nb" }))).toMatchObject({
      corps: "a\nb",
      nom: "",
    });
  });
});

describe("pages des modèles", () => {
  it("ferme tout à un compte sans droit", async () => {
    const { id } = await modele();
    await seConnecter(await compte());
    for (const html of [await liste(), await fiche(id), await nouveau()]) {
      expect(html).toContain("Page réservée");
      expect(html).not.toContain("Modèle fictif");
    }
  });

  it("laisse un responsable lire sans les commandes", async () => {
    const { id } = await modele();
    await seConnecter(await responsable("transport"));
    const html = await liste();
    expect(html).toContain("Modèle fictif");
    expect(html).toContain("Écrire avec ce modèle");
    expect(html).not.toContain("Nouveau modèle");

    const detail = await fiche(id);
    expect(detail).toContain("Tel que Prénom-Exemple NOM-EXEMPLE le recevrait");
    expect(detail).toContain("[à compléter : lieu]");
    expect(detail).toContain(`/admin/communication/nouveau?modele=${id}`);
    for (const commande of ["Modifier ce modèle", "Dupliquer", "Confirmer la suppression"]) {
      expect(detail).not.toContain(commande);
    }
    expect(await nouveau()).toContain("Page réservée");
  });

  it("offre à l’habilité de modifier, dupliquer et supprimer, sauf un modèle fourni", async () => {
    const libre = await modele();
    const fourni = await modele({ origine: "essai:EMAIL" });
    await seConnecter(await habilite());

    const detail = await fiche(libre.id);
    expect(detail).toContain("Modifier ce modèle");
    expect(detail).toContain("Confirmer la suppression");
    expect(await fiche(fourni.id)).not.toContain("Confirmer la suppression");

    const copie = await nouveau({ copie: libre.id });
    expect(copie).toContain("Copie de Modèle fictif");
    // Sans script, la liste des variables reste lisible.
    expect(copie).toContain("{{lienSuivi}}");
    expect(await fiche("inconnu")).toContain("Modèle introuvable");
  });
});

describe("actions des modèles", () => {
  it("garde la saisie refusée et crée un modèle valable", async () => {
    await seConnecter(await administrateur());
    const refus = await soumettreCreation(
      {},
      formulaire({ nom: "Essai", canal: "EMAIL", categorie: "PRATIQUE", corps: "Bonjour" }),
    );
    expect(refus.erreurs?.objet).toBeDefined();
    expect(refus.valeurs?.corps).toBe("Bonjour");

    await expect(
      soumettreCreation(
        {},
        formulaire({ nom: "Essai", canal: "WHATSAPP", categorie: "PRATIQUE", corps: "Salut" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(await db.modeleMessage.count()).toBe(1);
  });

  it("ne supprime pas un modèle fourni", async () => {
    const { id } = await modele({ origine: "essai:EMAIL" });
    await seConnecter(await administrateur());
    const etat = await soumettreSuppression({}, formulaire({ id }));
    expect(Object.values(etat.erreurs ?? {}).flat().join()).toContain("ne se supprime pas");
    expect(await db.modeleMessage.count()).toBe(1);
  });
});
