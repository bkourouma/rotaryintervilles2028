import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  lireMoment,
  phraseChangement,
  phraseCible,
  phrasesConfirmation,
  phrasesEcarts,
} from "@/components/admin/communication/nouveau/affichage";
import { type CiblesPermises, ciblesPermises } from "@/components/admin/communication/nouveau/cibles";
import type { EtatParcours } from "@/components/admin/communication/nouveau/etat";
import {
  passagesACompleter,
  remarques,
  variablesProposees,
} from "@/components/admin/communication/nouveau/message";
import { Parcours } from "@/components/admin/communication/nouveau/Parcours";
import {
  appliquerModele,
  brouillonDeSaisie,
  cibleDeSaisie,
  erreursDeSaisie,
  lireSaisie,
  type Saisie,
  saisieDeCampagne,
  saisieDeModele,
} from "@/components/admin/communication/nouveau/saisie";
import type { Profil } from "@/server/communication/droits";
import { MODELES_FOURNIS } from "@/server/communication/modeles/fournis";
import { cibleAudienceSchema } from "@/server/communication/validation/audiences";
import { IDS_COMMISSION } from "@/server/projet/referentiel";

vi.mock("@/components/admin/communication/nouveau/actions", () => ({ avancer: vi.fn() }));

const profil = (surcharges: Partial<Profil> = {}): Profil => ({
  id: "compte-fictif",
  nom: "Compte Fictif",
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  communication: false,
  appartenances: [],
  ...surcharges,
});
const administrateur = profil({ role: "ADMINISTRATEUR" });
const habilite = profil({ communication: true });
const responsable = profil({
  appartenances: [
    { commission: "transport", role: "RESPONSABLE" },
    { commission: "finances", role: "MEMBRE" },
  ],
});

const formulaire = (champs: Record<string, string | string[]>) => {
  const donnees = new FormData();
  for (const [nom, valeurs] of Object.entries(champs)) {
    for (const valeur of [valeurs].flat()) donnees.append(nom, valeur);
  }
  return donnees;
};
const cibleLue = (champs: Record<string, string | string[]>) =>
  cibleDeSaisie(lireSaisie(formulaire(champs)));

describe("cibles proposées selon le compte", () => {
  it("ouvre tout à un administrateur", () => {
    const cibles = ciblesPermises(administrateur);
    expect(cibles.types).toEqual(["INSCRITS", "CLUBS", "COMITE"]);
    expect(cibles.selections).toEqual(["TOUS", "RESPONSABLES", "ROLE", "COMMISSION"]);
    expect(cibles.commissions).toHaveLength(IDS_COMMISSION.length);
  });

  it("n’ouvre pas le comité à un habilité", () => {
    expect(ciblesPermises(habilite)).toEqual({
      types: ["INSCRITS", "CLUBS"],
      selections: [],
      commissions: [],
    });
  });

  it("borne un responsable à sa commission", () => {
    expect(ciblesPermises(responsable)).toEqual({
      types: ["COMITE"],
      selections: ["COMMISSION"],
      commissions: [{ id: "transport", nom: "Transport" }],
    });
  });

  it("ne propose rien à un membre, ni à un compte désactivé", () => {
    for (const compte of [
      profil(),
      profil({ appartenances: [{ commission: "transport", role: "MEMBRE" }] }),
      profil({ role: "ADMINISTRATEUR", actif: false }),
    ]) {
      expect(ciblesPermises(compte).types).toEqual([]);
    }
  });
});

describe("lecture du formulaire vers la cible", () => {
  it("omet les cases décochées et les champs vides", () => {
    const cible = cibleLue({
      type: "INSCRITS",
      "inscrits-destinataires": "TOUS",
      "inscrits-besoinNavette": "true",
      "inscrits-club": "   ",
      "inscrits-typeDossier": "",
    });
    expect(cible).toEqual({ type: "INSCRITS", destinataires: "TOUS", besoinNavette: "true" });
    // Une case décochée reste « indifférent » : elle ne devient jamais « non ».
    const lue = cibleAudienceSchema.parse(cible);
    expect(lue).toMatchObject({ besoinNavette: true, statuts: [] });
    for (const absent of ["sortieAgroforesterie", "apresMidiBogats", "club", "typeDossier"]) {
      expect(lue).not.toHaveProperty(absent);
    }
  });

  it("ignore les filtres d’un autre type de cible", () => {
    const champs = {
      "inscrits-statuts": ["PAYE"],
      "inscrits-club": "Club Fictif",
      "clubs-statuts": ["EN_ATTENTE_PAIEMENT"],
      "comite-selection": "ROLE",
      "comite-role": "MEMBRE",
      "comite-commission": "transport",
    };
    expect(cibleLue({ ...champs, type: "CLUBS" })).toEqual({
      type: "CLUBS",
      statuts: ["EN_ATTENTE_PAIEMENT"],
    });
    expect(cibleLue({ ...champs, type: "COMITE" })).toEqual({
      type: "COMITE",
      selection: "ROLE",
      role: "MEMBRE",
    });
  });

  it("ne devine ni cible absente, ni commission oubliée", () => {
    const incompletes: Record<string, string | string[]>[] = [
      {},
      { type: "TOUT_LE_MONDE" },
      { type: "COMITE" },
      { type: "COMITE", "comite-selection": "COMMISSION" },
      { type: "INSCRITS", "inscrits-statuts": ["PAYE", "INCONNU"] },
    ];
    for (const champs of incompletes) {
      expect(cibleAudienceSchema.safeParse(cibleLue(champs)).success).toBe(false);
    }
  });

  it("redonne la même cible à un brouillon repris", () => {
    for (const entree of [
      {
        type: "INSCRITS",
        destinataires: "PAYEURS",
        statuts: ["PAYE", "ANNULE"],
        typeDossier: "GROUPE",
        formules: ["SIMPLE"],
        qualites: ["INVITE"],
        club: "Club Fictif",
        joursArrivee: ["JEUDI"],
        hebergements: ["NON_DECIDE"],
        besoinNavette: true,
      },
      { type: "INSCRITS" },
      { type: "CLUBS", statuts: ["PAYE"] },
      { type: "COMITE", selection: "TOUS" },
      { type: "COMITE", selection: "COMMISSION", commission: "transport" },
      { type: "COMITE", selection: "ROLE", role: "ADMINISTRATEUR" },
    ]) {
      const cible = cibleAudienceSchema.parse(entree);
      const saisie = saisieDeCampagne({
        nom: "Envoi fictif",
        canal: "EMAIL",
        categorie: "PRATIQUE",
        modeWhatsApp: null,
        objet: "Objet",
        corps: "Texte",
        modeleMetaNom: null,
        modeleMetaLangue: null,
        cible,
      });
      expect(cibleAudienceSchema.parse(cibleDeSaisie(saisie))).toEqual(cible);
    }
  });

  it("garde des retours à la ligne simples", () => {
    expect(lireSaisie(formulaire({ corps: "Un\r\nDeux" })).corps).toEqual(["Un\nDeux"]);
  });

  it("range les erreurs du moteur sous les champs du formulaire", () => {
    expect(
      erreursDeSaisie(
        { "cible.commission": ["a"], "cible.type": ["b"], corps: ["c"], modeleMetaNom: ["d"] },
        { type: ["COMITE"] },
      ),
    ).toEqual({ "comite-commission": ["a"], type: ["b"], corps: ["c"], metaNom: ["d"] });
  });
});

describe("brouillon enregistré", () => {
  it("n’envoie ni objet par WhatsApp, ni réglage WhatsApp par e-mail", () => {
    const saisie: Saisie = {
      mode: ["LIEN"],
      categorie: ["PRATIQUE"],
      objet: ["Objet fictif"],
      corps: ["Texte"],
      metaNom: ["modele_fictif"],
      type: ["CLUBS"],
    };
    expect(brouillonDeSaisie({ ...saisie, canal: ["EMAIL"] })).toMatchObject({
      nom: "Objet fictif",
      modeWhatsApp: undefined,
      modeleMetaNom: undefined,
    });
    const whatsapp = brouillonDeSaisie(
      { ...saisie, canal: ["WHATSAPP"] },
      new Date("2027-03-03T10:00:00Z"),
    );
    expect(whatsapp.objet).toBeUndefined();
    expect(whatsapp.nom.replace(/\s/g, " ")).toBe("Message WhatsApp du 3 mars 2027");
  });
});

describe("modèles", () => {
  const fourni = (origine: string) => ({
    ...MODELES_FOURNIS.find((modele) => modele.origine === origine)!,
    modeleMetaNom: null,
    modeleMetaLangue: null,
  });

  it("présélectionne « en attente de paiement » quand le modèle réclame un montant", () => {
    const { saisie, limite } = saisieDeModele(fourni("rappel-paiement:EMAIL"));
    expect(limite).toBe(true);
    expect(cibleDeSaisie({ ...saisie, type: ["INSCRITS"] })).toMatchObject({
      statuts: ["EN_ATTENTE_PAIEMENT"],
    });
    expect(cibleDeSaisie({ ...saisie, type: ["CLUBS"] })).toMatchObject({
      statuts: ["EN_ATTENTE_PAIEMENT"],
    });
  });

  it("ne touche ni aux filtres ni à la catégorie dans les autres cas", () => {
    const depart: Saisie = {
      canal: ["EMAIL"],
      categorie: ["INFORMATION"],
      "inscrits-statuts": ["PAYE"],
    };
    const { saisie, limite } = appliquerModele(depart, fourni("informations-arrivee:EMAIL"));
    expect(limite).toBe(false);
    expect(saisie).toMatchObject(depart);
  });
});

describe("catégorie d’un modèle repris", () => {
  const modele = (categorie: "PRATIQUE" | "INFORMATION") => ({
    id: "modele-fictif",
    nom: "Modèle fictif",
    canal: "EMAIL" as const,
    categorie,
    objet: "Objet fictif",
    corps: "Texte fictif",
    modeleMetaNom: null,
    modeleMetaLangue: null,
  });

  it("fait passer l’envoi en information avec un modèle d’information", () => {
    const { saisie, effet } = appliquerModele(
      { categorie: ["PRATIQUE"] },
      modele("INFORMATION"),
    );
    expect(effet).toBe("devient-information");
    expect(saisie).toMatchObject({ categorie: ["INFORMATION"], modeleRepris: ["modele-fictif"] });
  });

  it("n’élargit jamais un envoi d’information avec un modèle pratique", () => {
    const { saisie, effet } = appliquerModele({ categorie: ["INFORMATION"] }, modele("PRATIQUE"));
    expect(effet).toBe("reste-information");
    expect(saisie.categorie).toEqual(["INFORMATION"]);
  });
});

describe("texte du message", () => {
  it("propose les seules variables qui ont un sens pour la cible", () => {
    expect(variablesProposees("COMITE", "PRATIQUE")).toEqual(["prenom", "nom"]);
    expect(variablesProposees("COMITE", "INFORMATION")).toContain("lienDesabonnement");
    expect(variablesProposees("CLUBS", "PRATIQUE")).not.toContain("formule");
    expect(variablesProposees("INSCRITS", "PRATIQUE")).toContain("montantDu");
    expect(variablesProposees("INSCRITS", "PRATIQUE")).not.toContain("lienDesabonnement");
  });

  it("repère les passages à compléter, comme le moteur", () => {
    expect(
      passagesACompleter("Lieu : [à compléter : lieu]\nHeure : [ A COMPLETER ] et [note]"),
    ).toEqual(["[à compléter : lieu]", "[ A COMPLETER ]"]);
    expect(passagesACompleter("[à compléter : jamais fermé\nsuite")).toEqual([
      "[à compléter : jamais fermé",
    ]);
    expect(passagesACompleter("a\u0300 [a\u0300 comple\u0301ter]")).toHaveLength(1);
    expect(passagesACompleter("Rien à compléter ici.")).toEqual([]);
  });

  it("prévient avant l’envoi", () => {
    expect(remarques("Bonjour {{prenom}}", "INSCRITS")).toEqual([]);
    expect(remarques("{{montantDu}}", "INSCRITS", ["EN_ATTENTE_PAIEMENT"])).toEqual([]);
    expect(remarques("{{montantDu}}", "INSCRITS")[0]).toContain("en attente de paiement");
    expect(remarques("{{reference}}", "COMITE")[0]).toContain("référence");
    expect(remarques("[à compléter : lieu]", "COMITE")[0]).toContain("[à compléter : lieu]");
  });
});

describe("phrases", () => {
  const inscrits = cibleAudienceSchema.parse({
    type: "INSCRITS",
    destinataires: "PAYEURS",
    statuts: ["EN_ATTENTE_PAIEMENT"],
    club: "Baobab",
    besoinNavette: "true",
  });

  it("redit la cible et ses filtres en toutes lettres", () => {
    const phrase = phraseCible(inscrits);
    for (const dit of ["Inscrits", "payeurs seulement", "En attente de paiement", "Baobab", "navette"]) {
      expect(phrase).toContain(dit);
    }
    expect(phraseCible(cibleAudienceSchema.parse({ type: "INSCRITS" }))).toMatch(/annulés/);
    // Au milieu de la phrase, pas de majuscule.
    expect(phraseCible(cibleAudienceSchema.parse({ type: "INSCRITS" }))).toContain(": tous, sauf les annulés");
    expect(
      phraseCible(
        cibleAudienceSchema.parse({
          type: "COMITE",
          selection: "COMMISSION",
          commission: "transport",
        }),
      ),
    ).toContain("Transport");
  });

  it("dit les écarts par motif, sans les motifs à zéro", () => {
    const parMotif = {
      SANS_ACCORD: 12,
      DESABONNE: 3,
      CONTACT_MANQUANT: 2,
      CONTACT_INVALIDE: 0,
      DOUBLON: 0,
      DONNEE_MANQUANTE: 0,
      COMPTE_DESACTIVE: 0,
    };
    expect(phrasesEcarts(parMotif, "WHATSAPP").map((p) => p.replace(/\s/g, " "))).toEqual([
      "12 sans accord",
      "3 désabonnés",
      "2 sans numéro",
    ]);
  });

  const confirmer = (
    envoi: Partial<Parameters<typeof phrasesConfirmation>[0]>,
    moment: "maintenant" | "planifie" = "maintenant",
  ) =>
    phrasesConfirmation(
      { canal: "EMAIL", modeWhatsApp: null, categorie: "PRATIQUE", cible: inscrits, ...envoi },
      12,
      moment,
    )
      .join(" ")
      .replace(/\s/g, " ");

  it("redit le nombre et qui le reçoit au moment de confirmer", () => {
    const phrase = confirmer({});
    expect(phrase).toContain("12 destinataires vont recevoir ce message par e-mail");
    expect(phrase).toContain("Baobab");
    expect(phrase).toContain("sans accord et malgré un désabonnement");
    expect(confirmer({ categorie: "INFORMATION" })).not.toContain("sans accord");
  });

  it("ne dit pas qu’un message part quand il faut ouvrir des liens", () => {
    const phrase = confirmer({ canal: "WHATSAPP", modeWhatsApp: "LIEN" });
    expect(phrase).toContain("12 liens WhatsApp");
    expect(phrase).toContain("Rien ne part tout seul");
  });

  it("dit qu’un envoi planifié dépend du planificateur", () => {
    expect(confirmer({}, "planifie")).toContain("planificateur du site");
  });

  it("redit l’ancien et le nouveau nombre après un changement", () => {
    expect(phraseChangement(12, 13)).toMatch(/12 .*13 maintenant.*Rien n’est parti/);
    expect(phraseChangement(12, 12)).toContain("ont changé");
    expect(phraseChangement(null, 5)).toContain("ont changé");
  });

  it("lit le jour et l’heure de Daloa, et refuse une date qui n’existe pas", () => {
    expect(lireMoment("2027-03-03", "14:05")?.toISOString()).toBe("2027-03-03T14:05:00.000Z");
    for (const [jour, heure] of [
      ["2027-02-31", "10:00"],
      ["2027-03-03", "25:00"],
      ["2027-03-03", ""],
      ["", "10:00"],
      ["03/03/2027", "10:00"],
    ]) {
      expect(lireMoment(jour, heure)).toBeNull();
    }
  });
});

describe("formulaire affiché", () => {
  const afficher = (etat: Partial<EtatParcours>, cibles: CiblesPermises) =>
    renderToStaticMarkup(
      createElement(Parcours, {
        initial: { etape: 1, saisie: {}, tour: 0, ...etat },
        adresse: "/admin/communication/nouveau",
        cibles,
        canaux: { courriel: true, whatsappAutomatique: false, desabonnement: true },
        modeles: [],
      }),
    );
  const saisie: Saisie = {
    canal: ["EMAIL"],
    categorie: ["PRATIQUE"],
    "inscrits-club": ["Club Fictif"],
  };

  it("ne présélectionne ni canal ni catégorie", () => {
    const html = afficher({}, ciblesPermises(administrateur));
    expect(html).not.toContain("checked");
    expect(html).toContain("malgré un désabonnement");
  });

  it("ne propose plus « pratique » sur un brouillon enregistré en information", () => {
    const html = afficher(
      { informationSeule: true, saisie: { canal: ["EMAIL"], categorie: ["INFORMATION"] } },
      ciblesPermises(administrateur),
    );
    expect(html).not.toContain('value="PRATIQUE"');
    expect(html).toContain('value="INFORMATION"');
    expect(html).toContain("écrivez un nouveau message");
  });

  it("montre à chacun ses seules cibles", () => {
    const admin = afficher({ etape: 2, saisie }, ciblesPermises(administrateur));
    expect(admin).toContain('value="INSCRITS"');
    expect(admin).toContain('value="TOUS"');
    const habilitee = afficher({ etape: 2, saisie }, ciblesPermises(habilite));
    expect(habilitee).toContain('value="CLUBS"');
    expect(habilitee).not.toContain("comite-");
    const resp = afficher({ etape: 2, saisie }, ciblesPermises(responsable));
    expect(resp).toContain('name="type" value="COMITE"');
    expect(resp).toContain('value="transport"');
    expect(resp).not.toContain('value="finances"');
    expect(resp).not.toContain('value="INSCRITS"');
    expect(resp).not.toContain('value="RESPONSABLES"');
  });

  it("n’offre de continuer qu’avec un aperçu des destinataires", () => {
    const sans = afficher({ etape: 2, saisie }, ciblesPermises(administrateur));
    expect(sans).not.toContain('value="continuer"');
    expect(sans).not.toContain('name="apercuDe"');
  });

  it("fait voyager les choix des autres étapes en champs cachés, sans les doubler", () => {
    const html = afficher(
      { etape: 3, saisie: { ...saisie, type: ["INSCRITS"], corps: ["Bonjour"] } },
      ciblesPermises(administrateur),
    );
    expect(html).toContain('type="hidden" name="inscrits-club" value="Club Fictif"');
    expect(html.match(/name="corps"/g)).toHaveLength(1);
    // La touche Entrée affiche l’aperçu : elle ne remplace pas le texte et n’enregistre rien.
    const [premierBouton] = html.match(/<button[^>]*>/) ?? [];
    expect(premierBouton).toMatch(/type="submit"/);
    expect(premierBouton).toMatch(/value="apercu"/);
  });

  it("redit à l’étape « Message » à qui l’on écrit, et sous quelle catégorie", () => {
    const etape = (categorie: string) =>
      afficher(
        {
          etape: 3,
          saisie: {
            canal: ["EMAIL"],
            categorie: [categorie],
            type: ["INSCRITS"],
            "inscrits-destinataires": ["PAYEURS"],
          },
        },
        ciblesPermises(administrateur),
      ).replace(/\s/g, " ");
    const pratique = etape("PRATIQUE");
    for (const dit of ["E-mail", "Message pratique", "payeurs seulement", "malgré un désabonnement"]) {
      expect(pratique).toContain(dit);
    }
    const information = etape("INFORMATION");
    expect(information).toContain("Message d’information");
    expect(information).not.toContain("malgré un désabonnement");
  });
});
