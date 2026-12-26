// Parcours « Nouveau message » contre une vraie base d’essai : du premier choix au lancement.
// Aucun envoi réel : le transport de courriel garde les messages en mémoire.
import {
  administrateur,
  habilite,
  membre,
  responsable,
  seConnecter,
  seDeconnecter,
  viderCommunication,
} from "../../server/communication/helpers";
import { dossier, participant } from "../../server/helpers/base";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import PageNouveauMessage from "@/app/admin/(espace)/communication/nouveau/page";
import {
  MODELE_ILLISIBLE,
  TEXTE_D_INFORMATION,
  TEXTE_DEJA_EN_INFORMATION,
} from "@/components/admin/communication/nouveau/etapes";
import { INFORMATION_ENREGISTREE } from "@/components/admin/communication/nouveau/affichage";
import {
  avancer,
  soumettreEssai,
  soumettreLancement,
} from "@/components/admin/communication/nouveau/actions";
import type { EtatParcours } from "@/components/admin/communication/nouveau/etat";
import { type Verification, verifier } from "@/components/admin/communication/nouveau/verification";
import { consommerTemoin } from "@/components/admin/temoin";
import { creerDossier } from "@/server/actions/inscription";
import { creerCampagne, modifierCampagne } from "@/server/communication/actions/campagnes";
import { annulerCampagne } from "@/server/communication/actions/envois";
import {
  creerModele,
  listerModeles,
  supprimerModele,
} from "@/server/communication/actions/modeles";
import { reinitialiserDebitEssais } from "@/server/communication/campagnes/essai";
import { definirWhatsApp } from "@/server/communication/whatsapp";
import { type Courriel, definirMailer } from "@/server/courriels";
import { compteConnecte } from "@/server/auth/garde";
import { db } from "@/server/db";
import { reinitialiserDebit } from "@/server/debit";

vi.mock(
  "next/headers",
  async () => (await import("../../server/communication/helpers")).enTetesSimules,
);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/communication/actions/campagnes", async (original) => {
  const reel = await original<typeof import("@/server/communication/actions/campagnes")>();
  return { ...reel, modifierCampagne: vi.fn(reel.modifierCampagne) };
});
vi.mock("next/navigation", () => ({
  RedirectType: { replace: "replace" },
  redirect: (adresse: string) => {
    throw new Error(`redirection ${adresse}`);
  },
}));
// Composant serveur asynchrone : hors de portée du rendu statique, et testé ailleurs.
vi.mock("@/components/admin/BandeauResultat", () => ({ BandeauResultat: () => null }));

const DEPART: EtatParcours = { etape: 1, saisie: {}, tour: 0 };
const envoyes: Courriel[] = [];

beforeEach(async () => {
  await viderCommunication();
  envoyes.length = 0;
  reinitialiserDebit();
  reinitialiserDebitEssais();
  vi.stubEnv("APP_URL", "https://site.example.test");
  definirMailer({ envoyer: async (courriel) => void envoyes.push(courriel) });
  definirWhatsApp(null);
});
afterEach(() => {
  vi.unstubAllEnvs();
  definirWhatsApp(undefined);
});

type Champs = Record<string, string | string[]>;
const formulaire = (champs: Champs) => {
  const donnees = new FormData();
  for (const [nom, valeurs] of Object.entries(champs)) {
    for (const valeur of [valeurs].flat()) donnees.append(nom, valeur);
  }
  return donnees;
};
const soumettre = (champs: Champs) => avancer(DEPART, formulaire(champs));

/** Une personne inscrite, avec ou sans accord aux informations. */
async function inscrire(numero: number, accordInformation = false) {
  const personne = {
    nom: "Essai",
    prenoms: `Personne Fictive ${numero}`,
    email: `personne.${numero}@example.test`,
    telephone: `07000001${String(numero).padStart(2, "0")}`,
    accordInformation,
  };
  const resultat = await creerDossier(
    dossier({ payeur: personne, participants: [participant(personne)] }),
  );
  expect(resultat).toMatchObject({ ok: true });
  envoyes.length = 0;
}

const INSCRITS = {
  canal: "EMAIL",
  categorie: "PRATIQUE",
  type: "INSCRITS",
  "inscrits-destinataires": "TOUS",
};
const MESSAGE = { ...INSCRITS, etape: "3", objet: "Objet fictif", corps: "Bonjour {{prenom}}." };

async function enregistrer(champs: Champs = {}): Promise<string> {
  const erreur = await soumettre({ ...MESSAGE, intention: "continuer", ...champs }).then(
    (etat) => new Error(JSON.stringify(etat.erreurs)),
    (redirection: Error) => redirection,
  );
  const id = /nouveau\?brouillon=(.+)$/.exec(erreur.message)?.[1];
  if (!id) throw erreur;
  return id;
}

async function voir(id: string): Promise<Verification> {
  const resultat = await verifier(id);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat;
}

/** Ce que la page affichée enverrait à la confirmation. */
async function confirmation(id: string, champs: Champs = {}) {
  const { controle } = await voir(id);
  return formulaire({
    campagneId: id,
    empreinte: controle!.empreinte,
    contexte: controle!.contexte,
    moment: "maintenant",
    ...champs,
  });
}
const lancer = (donnees: FormData) => soumettreLancement({}, donnees);

/** Refus dû à des données changées : la page est relue, et le témoin porte la raison. */
async function raisonDuRefus(id: string, donnees: FormData): Promise<string> {
  await expect(lancer(donnees)).rejects.toThrow(
    `redirection /admin/communication/nouveau?brouillon=${id}#annonce`,
  );
  const compte = await compteConnecte();
  const annonce = await consommerTemoin(compte!.acteur);
  expect(annonce?.fait).toMatchObject({ type: "erreur", titre: "Envoi non lancé" });
  return annonce!.fait.detail;
}
const statutDe = async (id: string) =>
  (await db.campagne.findUniqueOrThrow({ where: { id } })).statut;

async function modeleDe(categorie: "PRATIQUE" | "INFORMATION"): Promise<string> {
  const liste = await listerModeles();
  const trouve =
    liste.ok &&
    liste.modeles.find(
      (m) => m.canal === "EMAIL" && m.categorie === categorie && !m.corps.includes("montantDu"),
    );
  if (!trouve) throw new Error(`Aucun modèle ${categorie}`);
  return trouve.id;
}

async function connecterAdmin() {
  const admin = await administrateur();
  await seConnecter(admin);
  return admin;
}

describe("étapes", () => {
  it("mène du canal au brouillon sans rien envoyer", async () => {
    await inscrire(1);
    await seConnecter(await habilite());

    const un = await soumettre({ etape: "1", intention: "continuer", canal: "EMAIL" });
    expect(un).toMatchObject({ etape: 1, focus: "erreur" });
    expect(un.erreurs).toHaveProperty("categorie");

    const deux = await soumettre({
      etape: "1",
      intention: "continuer",
      canal: "EMAIL",
      categorie: "PRATIQUE",
    });
    expect(deux).toMatchObject({ etape: 2, tour: 1 });
    expect(deux.audience).toBeUndefined();

    const vu = await soumettre({ ...INSCRITS, etape: "2", intention: "apercu" });
    expect(vu).toMatchObject({ etape: 2, audience: { nombreDestinataires: 1 } });
    const trois = await soumettre({
      ...INSCRITS,
      etape: "2",
      intention: "continuer",
      apercuDe: vu.apercuDe!,
    });
    expect(trois.etape).toBe(3);

    const id = await enregistrer();
    expect(await statutDe(id)).toBe("BROUILLON");
    expect(envoyes).toEqual([]);
  });

  it("écarte les personnes sans accord d’un message d’information, et le dit", async () => {
    await inscrire(1, true);
    await inscrire(2, false);
    await seConnecter(await habilite());
    const vu = await soumettre({
      ...INSCRITS,
      categorie: "INFORMATION",
      etape: "2",
      intention: "apercu",
    });
    expect(vu.audience).toMatchObject({
      nombreDestinataires: 1,
      nombreEcartes: 1,
      ecartesParMotif: { SANS_ACCORD: 1 },
    });
  });

  it("n’avance pas si le canal, la catégorie ou un filtre a changé depuis l’aperçu", async () => {
    await inscrire(1);
    await connecterAdmin();
    const { apercuDe } = await soumettre({ ...INSCRITS, etape: "2", intention: "apercu" });
    const changements: Champs[] = [
      { canal: "WHATSAPP" },
      { categorie: "INFORMATION" },
      { "inscrits-statuts": "PAYE" },
      { type: "CLUBS" },
      { apercuDe: "" },
    ];
    for (const change of changements) {
      const etat = await soumettre({
        ...INSCRITS,
        etape: "2",
        intention: "continuer",
        apercuDe: apercuDe!,
        ...change,
      });
      expect(etat).toMatchObject({ etape: 2, note: expect.stringContaining("à jour") });
      expect(etat.apercuDe).not.toBe(change.apercuDe ?? apercuDe);
    }
  });

  it("montre le message rempli pour une personne réelle, et refuse un texte invalide", async () => {
    await inscrire(1);
    await connecterAdmin();
    const vu = await soumettre({ ...MESSAGE, intention: "apercu" });
    expect(vu.apercu?.rendu).toMatchObject({ ok: true, texte: "Bonjour Personne Fictive 1." });
    for (const [champs, champ] of [
      [{ corps: "" }, "corps"],
      [{ objet: "" }, "objet"],
      [{ corps: "{{inconnue}}" }, "corps"],
      [{ corps: "{{lienDesabonnement}}" }, "corps"],
    ] as const) {
      const refus = await soumettre({ ...MESSAGE, ...champs, intention: "continuer" });
      expect(refus.etape).toBe(3);
      expect(refus.erreurs).toHaveProperty(champ);
    }
    expect(await db.campagne.count()).toBe(0);
  });

  it("limite aux paiements en attente avec le modèle de rappel, et le dit", async () => {
    await inscrire(1);
    await connecterAdmin();
    const modeles = await listerModeles();
    const rappel =
      modeles.ok &&
      modeles.modeles.find((m) => m.canal === "EMAIL" && m.corps.includes("montantDu"));
    const etat = await soumettre({
      ...MESSAGE,
      intention: "modele",
      modele: rappel ? rappel.id : "",
    });
    expect(etat.saisie["inscrits-statuts"]).toEqual(["EN_ATTENTE_PAIEMENT"]);
    expect(etat.note).toContain("en attente de paiement");
    expect(etat.saisie.corps?.[0]).toContain("{{montantDu}}");
  });

  it("passe en information avec un modèle d’information, et recalcule les destinataires", async () => {
    await inscrire(1, true);
    await inscrire(2, false);
    await connecterAdmin();
    const information = await modeleDe("INFORMATION");
    const etat = await soumettre({ ...MESSAGE, intention: "modele", modele: information });
    expect(etat.saisie).toMatchObject({
      categorie: ["INFORMATION"],
      modeleRepris: [information],
    });
    expect(etat.note).toContain("passe en « information »");
    expect(etat.audience).toMatchObject({ nombreDestinataires: 1, nombreEcartes: 1 });
    expect(etat.apercu).toBeUndefined();
    expect(etat.apercuDe).toBeUndefined();

    // Revenir au canal et choisir « pratique » ne rend pas ce texte envoyable sans accord.
    const retour = await soumettre({
      ...INSCRITS,
      etape: "1",
      intention: "continuer",
      modeleRepris: information,
    });
    expect(retour.saisie.categorie).toEqual(["INFORMATION"]);
    expect(retour.note).toContain("reste en « information »");
    // La saisie cachée envoyée sans JavaScript est celle-là : même refus à l’enregistrement.
    const id = await enregistrer({ modeleRepris: information });
    expect(await db.campagne.findUniqueOrThrow({ where: { id } })).toMatchObject({
      categorie: "INFORMATION",
    });
  });

  it("garde « information » quand le modèle repris est pratique, et le dit", async () => {
    await inscrire(1, true);
    await inscrire(2, false);
    await connecterAdmin();
    const etat = await soumettre({
      ...MESSAGE,
      categorie: "INFORMATION",
      intention: "modele",
      modele: await modeleDe("PRATIQUE"),
    });
    expect(etat.saisie.categorie).toEqual(["INFORMATION"]);
    expect(etat.note).toContain("reste en « information »");
    expect(etat.audience).toMatchObject({ nombreDestinataires: 1 });
  });

  it("applique la même règle au départ d’un modèle, page rendue sans JavaScript", async () => {
    await connecterAdmin();
    const information = await modeleDe("INFORMATION");
    const page = renderToStaticMarkup(
      await PageNouveauMessage({ searchParams: Promise.resolve({ modele: information }) }),
    );
    expect(page).toContain(`name="modeleRepris" value="${information}"`);
    const etat = await soumettre({
      ...INSCRITS,
      etape: "1",
      intention: "continuer",
      modeleRepris: information,
    });
    expect(etat).toMatchObject({ etape: 2, saisie: { categorie: ["INFORMATION"] } });
  });

  it("insère une variable sans JavaScript, et seulement une variable connue", async () => {
    await inscrire(1);
    await connecterAdmin();
    const avec = await soumettre({ ...MESSAGE, corps: "Bonjour", intention: "inserer:prenom" });
    expect(avec.saisie.corps).toEqual(["Bonjour {{prenom}}"]);
    const sans = await soumettre({ ...MESSAGE, corps: "Bonjour", intention: "inserer:autre" });
    expect(sans.saisie.corps).toEqual(["Bonjour"]);
  });

  it("rouvre une étape avec le contenu du brouillon, puis le modifie sans en créer un autre", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer({ "inscrits-club": "Club Fictif" });
    const ouvert = await soumettre({ etape: "4", campagneId: id, intention: "aller:3" });
    expect(ouvert).toMatchObject({
      etape: 3,
      campagneId: id,
      saisie: { corps: ["Bonjour {{prenom}}."], "inscrits-club": ["Club Fictif"] },
    });
    const enregistre = await soumettre({
      ...MESSAGE,
      campagneId: id,
      corps: "Autre texte",
      intention: "continuer",
    });
    expect(enregistre).toMatchObject({ etape: 4, campagneId: id });
    expect(await db.campagne.findMany()).toMatchObject([{ id, corps: "Autre texte" }]);
  });
});

describe("un envoi d’information ne s’élargit jamais", () => {
  const INFO = { categorie: "INFORMATION" };

  /** Deux personnes, dont une seule accepte les informations. */
  async function deuxPersonnes() {
    await inscrire(1, true);
    await inscrire(2, false);
    await connecterAdmin();
  }

  /** Destinataires que le serveur calcule pour le brouillon : 1 en information, 2 en pratique. */
  async function destinataires(id: string): Promise<number> {
    return (await voir(id)).controle!.audience.nombreDestinataires;
  }
  const categories = async () =>
    (await db.campagne.findMany()).map(({ categorie }) => categorie);

  it("refuse « pratique » sur un brouillon enregistré, sans rien enregistrer", async () => {
    await deuxPersonnes();
    const id = await enregistrer(INFO);
    const avant = await db.campagne.findUniqueOrThrow({ where: { id } });

    // Brouillon rouvert puis « Modifier le canal » : le choix n’est plus proposé.
    const ouvert = await soumettre({ etape: "4", campagneId: id, intention: "aller:1" });
    expect(ouvert).toMatchObject({ etape: 1, informationSeule: true });

    // Formulaire ancien (retour arrière, autre onglet) ou forgé, à chaque étape.
    for (const [etape, intention] of [
      ["1", "continuer"],
      ["2", "apercu"],
      ["3", "continuer"],
      ["3", "apercu"],
      ["3", "aller:2"],
    ]) {
      const etat = await soumettre({ ...MESSAGE, campagneId: id, etape, intention });
      expect(etat).toMatchObject({
        etape: 1,
        informationSeule: true,
        saisie: { categorie: ["INFORMATION"] },
      });
      expect(etat.erreurs).toHaveProperty("categorie");
    }
    expect(await db.campagne.findMany()).toEqual([avant]);
    expect(await destinataires(id)).toBe(1);
  });

  it("fait foi aussi quand le formulaire a été rempli avant le passage en information", async () => {
    await deuxPersonnes();
    const id = await enregistrer();
    expect(await destinataires(id)).toBe(2);
    // Un autre onglet le passe en information.
    await enregistrer({ campagneId: id, ...INFO }).catch(() => undefined);
    expect(await categories()).toEqual(["INFORMATION"]);
    const ancien = await soumettre({ ...MESSAGE, campagneId: id, intention: "continuer" });
    expect(ancien).toMatchObject({ etape: 1, informationSeule: true });
    expect(await categories()).toEqual(["INFORMATION"]);
    expect(await destinataires(id)).toBe(1);
  });

  it("montre le refus du moteur porté par la catégorie, comme la règle de l’écran", async () => {
    await deuxPersonnes();
    const id = await enregistrer();
    // Passé en information entre la lecture de l’écran et l’enregistrement.
    const refus = "Un message d’information ne devient pas un message pratique.";
    vi.mocked(modifierCampagne).mockResolvedValueOnce({
      ok: false,
      erreurs: { categorie: [refus] },
    });
    const etat = await soumettre({ ...MESSAGE, campagneId: id, intention: "continuer" });
    expect(etat).toMatchObject({
      etape: 1,
      informationSeule: true,
      saisie: { categorie: ["INFORMATION"] },
      erreurs: { categorie: [refus] },
    });
  });

  it("avertit d’un message pratique, choisi pour une nouvelle campagne", async () => {
    await deuxPersonnes();
    const id = await enregistrer();
    const html = renderToStaticMarkup(
      await PageNouveauMessage({ searchParams: Promise.resolve({ brouillon: id }) }),
    );
    expect(html).toContain("part sans accord et malgré un désabonnement");
  });

  it("laisse passer de pratique à information", async () => {
    await deuxPersonnes();
    const id = await enregistrer();
    const etat = await soumettre({ ...MESSAGE, ...INFO, campagneId: id, intention: "continuer" });
    expect(etat.etape).toBe(4);
    expect(await destinataires(id)).toBe(1);
  });

  it("dit sur un brouillon enregistré qu’il faut un nouveau message", async () => {
    await deuxPersonnes();
    const id = await enregistrer(INFO);
    const etat = await soumettre({
      ...MESSAGE,
      ...INFO,
      campagneId: id,
      intention: "modele",
      modele: await modeleDe("PRATIQUE"),
    });
    expect(etat.note).toContain(INFORMATION_ENREGISTREE);
    expect(etat.note).not.toContain("changez la catégorie");
  });

  it("garde « information » sur un formulaire d’avant le premier enregistrement", async () => {
    await deuxPersonnes();
    const premier = await enregistrer({ ...INFO, corps: "Nouvelles fictives." });
    // Retour arrière : le formulaire sans brouillon repart, « pratique » choisi à l’étape 1.
    const retour = await soumettre({
      ...INSCRITS,
      etape: "1",
      intention: "continuer",
      corps: "Nouvelles   fictives.\r\n",
    });
    expect(retour).toMatchObject({
      saisie: { categorie: ["INFORMATION"] },
      note: TEXTE_DEJA_EN_INFORMATION,
    });
    const second = await enregistrer({ corps: "Nouvelles fictives." });
    expect(second).not.toBe(premier);
    expect(await categories()).toEqual(["INFORMATION", "INFORMATION"]);
    expect(await destinataires(second)).toBe(1);
    // Un autre texte est un autre message : il reste libre.
    expect(await destinataires(await enregistrer({ corps: "Réunion fictive." }))).toBe(2);
  });

  it("garde « information » sans le champ caché, ou avec un champ falsifié", async () => {
    await deuxPersonnes();
    const information = await modeleDe("INFORMATION");
    const { saisie } = await soumettre({ ...MESSAGE, intention: "modele", modele: information });
    const corps = saisie.corps![0];
    const objet = saisie.objet![0];
    for (const champs of [
      { corps, objet },
      { corps, objet, modeleRepris: await modeleDe("PRATIQUE") },
      { modeleRepris: information },
    ]) {
      const id = await enregistrer(champs as Champs);
      expect(await db.campagne.findUniqueOrThrow({ where: { id } })).toMatchObject({
        categorie: "INFORMATION",
      });
      expect(await destinataires(id)).toBe(1);
    }
    const retour = await soumettre({
      ...INSCRITS,
      etape: "1",
      intention: "continuer",
      corps,
    });
    expect(retour.note).toBe(TEXTE_D_INFORMATION);
  });

  it("reste en information si le modèle repris a été supprimé ou est illisible", async () => {
    await deuxPersonnes();
    const cree = await creerModele({
      nom: "Modèle fictif",
      canal: "EMAIL",
      categorie: "INFORMATION",
      objet: "Objet fictif",
      corps: "Nouvelles fictives.",
    });
    if (!cree.ok) throw new Error(JSON.stringify(cree.erreurs));
    expect(await supprimerModele(cree.id)).toMatchObject({ ok: true });
    for (const modeleRepris of [cree.id, "inconnu"]) {
      const etat = await soumettre({
        ...INSCRITS,
        etape: "1",
        intention: "continuer",
        modeleRepris,
      });
      expect(etat).toMatchObject({
        saisie: { categorie: ["INFORMATION"] },
        note: MODELE_ILLISIBLE,
      });
    }
    const id = await enregistrer({ modeleRepris: cree.id, corps: "Texte retouché." });
    expect(await destinataires(id)).toBe(1);
  });

  it("ne bloque pas le texte d’un modèle pratique déjà envoyé en information", async () => {
    await deuxPersonnes();
    const pratique = await modeleDe("PRATIQUE");
    const { saisie } = await soumettre({ ...MESSAGE, intention: "modele", modele: pratique });
    const champs = { corps: saisie.corps![0], modeleRepris: pratique };
    await enregistrer({ ...champs, ...INFO }).catch(() => undefined);
    const id = await enregistrer({ corps: "Bonjour {{prenom}}." });
    expect(await destinataires(id)).toBe(2);
  });
});

describe("droits", () => {
  const COMMISSION = {
    ...MESSAGE,
    type: "COMITE",
    "comite-selection": "COMMISSION",
    "comite-commission": "transport",
  };

  it("laisse un responsable écrire à sa commission seulement, formulaire forgé compris", async () => {
    await inscrire(1);
    await seConnecter(await responsable("transport"));
    await expect(enregistrer(COMMISSION)).resolves.toBeTruthy();
    for (const cible of [
      MESSAGE,
      { ...COMMISSION, "comite-commission": "finances" },
      { ...COMMISSION, "comite-selection": "TOUS" },
    ]) {
      const refus = await soumettre({ ...cible, intention: "continuer" });
      expect(refus.erreurs).toBeDefined();
      expect(refus.audience).toBeUndefined();
      const apercu = await soumettre({ ...cible, etape: "2", intention: "apercu" });
      expect(apercu.audience).toBeUndefined();
    }
    expect(await db.campagne.count()).toBe(1);
  });

  it("ferme la page et le lancement à un membre", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);

    await seConnecter(await membre("transport"));
    const html = renderToStaticMarkup(await PageNouveauMessage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Page réservée");
    expect(html).not.toContain("<form");
    expect((await lancer(donnees)).erreurs).toBeDefined();
    expect(await statutDe(id)).toBe("BROUILLON");
    expect(envoyes).toEqual([]);
  });

  it("renvoie à la connexion sans session", async () => {
    seDeconnecter();
    await expect(soumettre({ etape: "1" })).rejects.toThrow("/admin/connexion");
    await expect(lancer(formulaire({ campagneId: "x" }))).rejects.toThrow("/admin/connexion");
    await expect(soumettreEssai({}, formulaire({ campagneId: "x" }))).rejects.toThrow(
      "/admin/connexion",
    );
  });
});

describe("lancement", () => {
  it("envoie ce qui a été confirmé, puis mène à la fiche", async () => {
    await inscrire(1);
    await inscrire(2);
    await connecterAdmin();
    const id = await enregistrer();
    await expect(lancer(await confirmation(id))).rejects.toThrow(
      `redirection /admin/communication/${id}`,
    );
    expect(envoyes.map(({ a }) => a).sort()).toEqual([
      "personne.1@example.test",
      "personne.2@example.test",
    ]);
  });

  it("refuse si les destinataires ont changé, avec le message du moteur, et n’envoie rien", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    await inscrire(2);
    expect(await raisonDuRefus(id, donnees)).toContain("ont changé depuis l’aperçu");
    // Confirmer de nouveau sans relire est encore refusé.
    await raisonDuRefus(id, donnees);
    expect(await statutDe(id)).toBe("BROUILLON");
    expect(envoyes).toEqual([]);
    await expect(lancer(await confirmation(id))).rejects.toThrow("redirection");
    expect(envoyes).toHaveLength(2);
  });

  it("garde le message du refus quand le nouvel état retire le formulaire", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    await db.dossierInscription.updateMany({ data: { statut: "ANNULE" } });
    expect(await raisonDuRefus(id, donnees)).toContain("destinataire");
  });

  it("refuse de même un envoi planifié, et un formulaire sans empreinte", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const planifie = await confirmation(id, {
      moment: "planifie",
      jour: "2099-03-03",
      heure: "14:05",
    });
    await inscrire(2);
    expect(await raisonDuRefus(id, planifie)).toContain("ont changé depuis l’aperçu");
    for (const empreinte of ["", "autre"]) {
      await raisonDuRefus(id, await confirmation(id, { empreinte }));
    }
    expect(await statutDe(id)).toBe("BROUILLON");
    expect(envoyes).toEqual([]);
  });

  it("mène à la fiche si le brouillon a été annulé entre-temps", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    expect(await annulerCampagne({ campagneId: id })).toMatchObject({ ok: true });
    await expect(lancer(donnees)).rejects.toThrow(`redirection /admin/communication/${id}`);
    expect(envoyes).toEqual([]);
  });

  it("refuse si une personne en a remplacé une autre, à nombre égal", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    await db.dossierInscription.updateMany({ data: { statut: "ANNULE" } });
    await inscrire(2);
    expect(await raisonDuRefus(id, donnees)).toContain("ont changé");
    expect(envoyes).toEqual([]);
  });

  it("refuse si le texte, l’objet ou la catégorie a été modifié ailleurs", async () => {
    await inscrire(1, true);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    const brouillon = {
      campagneId: id,
      nom: "Objet fictif",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      objet: "Objet fictif",
      corps: "Bonjour {{prenom}}.",
      cible: { type: "INSCRITS" },
    };
    for (const change of [
      { corps: "Autre texte" },
      // Une cible qui retient les mêmes personnes ne change pas l’envoi : le moteur l’accepte.
      { objet: "Autre objet" },
      { categorie: "INFORMATION" },
    ]) {
      expect(await modifierCampagne({ ...brouillon, ...change })).toMatchObject({ ok: true });
      await raisonDuRefus(id, donnees);
    }
    expect(envoyes).toEqual([]);
    // Un envoi passé en information le reste : seule une vérification relue permet de lancer.
    await expect(lancer(await confirmation(id))).rejects.toThrow(
      `redirection /admin/communication/${id}`,
    );
  });

  it("n’envoie qu’une fois sur un double clic ou un formulaire renvoyé", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    const donnees = await confirmation(id);
    const issues = await Promise.allSettled([lancer(donnees), lancer(donnees)]);
    for (const issue of issues) {
      expect(issue).toMatchObject({
        status: "rejected",
        reason: { message: `redirection /admin/communication/${id}` },
      });
    }
    await expect(lancer(donnees)).rejects.toThrow(`redirection /admin/communication/${id}`);
    expect(envoyes).toHaveLength(1);
  });

  it("signale un second brouillon identique né d’un retour arrière", async () => {
    await inscrire(1);
    await connecterAdmin();
    const premier = await enregistrer();
    const second = await enregistrer();
    const avant = await confirmation(second);
    await expect(lancer(await confirmation(premier))).rejects.toThrow("redirection");
    // Affiché avant le premier envoi, il ne le mentionnait pas : à relire.
    await raisonDuRefus(second, avant);
    expect(envoyes).toHaveLength(1);

    expect((await voir(second)).controle?.jumeau).toMatchObject({ id: premier, planifie: false });
    const html = renderToStaticMarkup(
      await PageNouveauMessage({ searchParams: Promise.resolve({ brouillon: second }) }),
    );
    expect(html).toContain("le même message");
  });

  it("bloque et annonce un passage à compléter, une cible vide, un e-mail sans compte d’envoi", async () => {
    await connecterAdmin();
    const vide = await voir(await enregistrer());
    expect(vide.bloquants).toHaveLength(1);

    await inscrire(1);
    const id = await enregistrer({ corps: "Lieu : [à compléter : lieu]" });
    const { bloquants } = await voir(id);
    expect(bloquants[0]).toContain("[à compléter : lieu]");
    expect(await raisonDuRefus(id, await confirmation(id))).toBe(bloquants.join(" "));
    const html = renderToStaticMarkup(
      await PageNouveauMessage({ searchParams: Promise.resolve({ brouillon: id }) }),
    );
    expect(html).toContain("ne peut pas encore partir");
    expect(html).not.toContain('name="empreinte"');
    expect(envoyes).toEqual([]);
  });

  it("montre une erreur corrigible quand le texte d’un brouillon est refusé", async () => {
    await inscrire(1);
    await connecterAdmin();
    const cree = await creerCampagne({
      nom: "Brouillon fictif",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      objet: "Objet",
      corps: "{{lienDesabonnement}}",
      cible: { type: "INSCRITS" },
    });
    const verification = await voir(cree.ok ? cree.id : "");
    expect(verification.controle).toBeNull();
    expect(verification.bloquants[0]).toContain("désabonnement");
  });

  it("prépare des liens WhatsApp, sans rien envoyer, et mène à leur page", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer({ canal: "WHATSAPP", nom: "Envoi fictif" });
    await expect(lancer(await confirmation(id))).rejects.toThrow(
      `redirection /admin/communication/${id}/whatsapp`,
    );
    expect(await db.destinataireCampagne.findMany()).toMatchObject([{ statut: "A_ENVOYER" }]);
  });

  it("planifie à l’heure de Daloa et refuse un moment passé ou impossible", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    for (const [jour, heure] of [
      ["2020-01-01", "10:00"],
      ["2099-02-31", "10:00"],
      ["", ""],
    ]) {
      const refus = await lancer(await confirmation(id, { moment: "planifie", jour, heure }));
      expect(refus).toMatchObject({ erreurs: { jour: [expect.any(String)] }, valeurs: { jour } });
    }
    expect(await statutDe(id)).toBe("BROUILLON");
    const donnees = await confirmation(id, {
      moment: "planifie",
      jour: "2099-03-03",
      heure: "14:05",
    });
    await expect(lancer(donnees)).rejects.toThrow(`redirection /admin/communication/${id}`);
    expect(await db.campagne.findUniqueOrThrow({ where: { id } })).toMatchObject({
      statut: "PLANIFIEE",
      planifieeLe: new Date("2099-03-03T14:05:00Z"),
    });
    expect(envoyes).toEqual([]);
  });

  it("ne rouvre pas un message lancé ou annulé", async () => {
    await inscrire(1);
    await connecterAdmin();
    const id = await enregistrer();
    expect(await annulerCampagne({ campagneId: id })).toMatchObject({ ok: true });
    const fiche = `redirection /admin/communication/${id}`;
    await expect(
      soumettre({ etape: "4", campagneId: id, intention: "aller:2" }),
    ).rejects.toThrow(fiche);
    await expect(
      soumettre({ ...MESSAGE, campagneId: id, intention: "continuer" }),
    ).rejects.toThrow(fiche);
    const html = renderToStaticMarkup(
      await PageNouveauMessage({ searchParams: Promise.resolve({ brouillon: id }) }),
    );
    expect(html).toContain("n’est plus un brouillon");
  });
});

describe("essai à soi-même", () => {
  it("part vers l’auteur seul, et laisse le brouillon intact", async () => {
    await inscrire(1);
    const admin = await connecterAdmin();
    const id = await enregistrer();
    await expect(soumettreEssai({}, formulaire({ campagneId: id }))).rejects.toThrow(
      `redirection /admin/communication/nouveau?brouillon=${id}`,
    );
    expect(envoyes.map(({ a }) => a)).toEqual([admin.email]);
    expect(await statutDe(id)).toBe("BROUILLON");
  });

  it("rend un lien à ouvrir par WhatsApp, ou dit que le numéro manque", async () => {
    await inscrire(1);
    const admin = await connecterAdmin();
    const id = await enregistrer({ canal: "WHATSAPP" });
    expect((await soumettreEssai({}, formulaire({ campagneId: id }))).erreurs).toBeDefined();
    await db.profilComite.create({
      data: { compteId: admin.id, whatsapp: "+2250700000099" },
    });
    expect(await soumettreEssai({}, formulaire({ campagneId: id }))).toEqual({
      lien: expect.stringMatching(/^https:\/\/wa\.me\/2250700000099\?text=/),
    });
  });
});
