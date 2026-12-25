// Corrections de finition : rendu sans navigateur (structure et textes, pas la mise en page).
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { InscriptionClub } from "@/components/inscription/club/InscriptionClub";
import { BarreActions } from "@/components/inscription/commun/BarreActions";
import { messageChoix } from "@/components/inscription/commun/champs";
import { insecable } from "@/components/inscription/commun/insecable";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import { Confirmation } from "@/components/inscription/paiement/Confirmation";
import { erreursDeclaration, type StatutConfirme } from "@/components/inscription/paiement/logique";
import { saisieInitiale, reducteur, validerEtape } from "@/components/inscription/parcours/etat";
import { detailFormule } from "@/components/inscription/parcours/presentation";
import { libelleReprise } from "@/components/inscription/suivi/logique";
import { Participants } from "@/components/inscription/suivi/Participants";
import { Recherche } from "@/components/inscription/suivi/Recherche";
import { formules, MOYENS_PAIEMENT } from "@/content/formules";
import type { VueDossier } from "@/server/inscriptions/recherche";
import { STATUTS_DOSSIER } from "@/server/validation/constantes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/inscription", () => ({ changerFormule: vi.fn(), creerDossier: vi.fn() }));
vi.mock("@/server/actions/club", () => ({ creerInscriptionClub: vi.fn() }));
vi.mock("@/server/actions/paiement", () => ({
  demarrerPaiement: vi.fn(),
  declarerPaiement: vi.fn(),
}));

function rendre<P extends object>(composant: ComponentType<P>, props: P): string {
  return renderToStaticMarkup(createElement(composant, props));
}
const texte = (html: string) => html.replace(/<[^>]+>/g, "").replace(/[\u00A0\u202F]/g, " ");

describe("choix sans réponse", () => {
  // Les messages viennent des vrais schémas : si le serveur les reformule, ce test le dit.
  it("nomme ce qu’il faut choisir, pour soi et pour autrui", () => {
    const saisie = reducteur(saisieInitiale(), { type: "choisirType", valeur: "INDIVIDUELLE" });
    const attendus = {
      qualite: [2, "Choisissez votre qualité.", "Choisissez sa qualité."],
      formule: [3, "Choisissez votre formule.", "Choisissez sa formule."],
      jourArrivee: [4, "Choisissez votre jour d’arrivée.", "Choisissez son jour d’arrivée."],
      modeTransport: [4, "Choisissez votre transport.", "Choisissez son transport."],
      hebergement: [4, "Choisissez votre hébergement.", "Choisissez son hébergement."],
      tailleTshirt: [4, "Choisissez votre taille.", "Choisissez sa taille."],
    } as const;
    for (const [champ, [etape, soi, autrui]] of Object.entries(attendus)) {
      const erreurs = validerEtape(saisie, etape);
      const cle = `participants.0.${champ}`;
      expect(erreurs[cle], cle).toBeDefined();
      const choix = champ as keyof typeof attendus;
      expect(messageChoix(erreurs, cle, choix)).toBe(soi);
      expect(messageChoix(erreurs, cle, choix, false)).toBe(autrui);
    }
    expect(messageChoix(validerEtape(saisieInitiale(), 1), "type", "type")).toBe(
      "Choisissez une des deux réponses.",
    );
  });

  it("couvre le moyen de paiement et laisse passer un message précis", () => {
    const erreurs = erreursDeclaration({
      reference: "DAL-TEST2345",
      email: "testeur@example.test",
      moyen: null,
      referenceTransaction: "TEST-0001",
    })!;
    expect(messageChoix(erreurs, "moyen", "moyen")).toBe("Choisissez le moyen utilisé.");
    expect(messageChoix({ formule: ["Formule réservée."] }, "formule", "formule")).toBe(
      "Formule réservée.",
    );
    expect(messageChoix({}, "formule", "formule")).toBeUndefined();
  });
});

describe("barre d’actions", () => {
  it("reste dans le flux quand on le demande", () => {
    expect(rendre(BarreActions, { children: "x" })).toContain("data-collante");
    expect(rendre(BarreActions, { statique: true, children: "x" })).not.toContain("data-collante");
  });
});

describe("bloc de paiement", () => {
  const props = {
    mode: "en-ligne" as const,
    genre: "dossier" as const,
    reference: "DAL-TEST2345",
    email: "testeur@example.test",
    montantFcfa: 70_000,
    onStatut: () => {},
  };

  it("montre le montant une fois, sans répéter la référence", () => {
    const html = texte(rendre(BlocPaiement, props));
    expect(html.match(/70 000 FCFA/g)).toHaveLength(1);
    expect(html).not.toContain(props.reference);
    expect(html).toContain(`Moyens acceptés : ${MOYENS_PAIEMENT}.`);
    expect(html).toContain("Continuer vers le paiement");
  });

  it("propose de reprendre après un refus ou un paiement ouvert", () => {
    expect(libelleReprise("attente")).toBeUndefined();
    for (const etat of ["echec", "ouvert"] as const) {
      const html = texte(rendre(BlocPaiement, { ...props, libelleAction: libelleReprise(etat) }));
      expect(html).toContain("Reprendre le paiement");
      expect(html).not.toContain("Continuer vers le paiement");
    }
  });
});

describe("confirmation", () => {
  const statuts = STATUTS_DOSSIER.filter(
    (statut): statut is StatutConfirme => statut !== "EN_ATTENTE_PAIEMENT",
  );
  it.each(statuts)("%s : un h1, la référence une fois", (statut) => {
    const html = rendre(Confirmation, {
      genre: "dossier",
      reference: "DAL-TEST2345",
      montantFcfa: 70_000,
      statut,
    });
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/DAL-TEST2345/g)).toHaveLength(1);
  });
});

describe("conventions des formulaires", () => {
  it("ne marque aucun champ « obligatoire », mais l’annonce", () => {
    // Rendu serveur du club : l’en-tête seul ; la recherche porte la même convention.
    const html = rendre(Recherche, {
      erreurs: {},
      enCours: false,
      libelle: "Chercher",
      onErreurs: () => {},
      onRecherche: () => {},
    });
    expect(html).not.toContain("obligatoire");
    expect(html.match(/aria-required="true"/g)).toHaveLength(2);
  });

  it("garde un seul titre au club avant l’hydratation", () => {
    const html = rendre(InscriptionClub, { mode: "en-ligne" });
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(texte(html)).toContain("200 000 FCFA");
  });

  it("protège « t-shirt » de la coupure sans changer le texte", () => {
    const html = renderToStaticMarkup(insecable("Kit (sac, t-shirt, livret) : T-shirt"));
    expect(html.match(/white-space:nowrap/g)).toHaveLength(2);
    expect(texte(html)).toBe("Kit (sac, t-shirt, livret) : T-shirt");
  });
});

describe("suivi", () => {
  it("donne le contenu de chaque formule, avec sa remarque", () => {
    for (const formule of formules) {
      const detail = detailFormule(formule);
      for (const inclusion of formule.inclusions) expect(detail).toContain(inclusion);
      if (formule.remarque) expect(detail).toContain(formule.remarque);
    }
  });

  it("n’ouvre le changement de formule que sur un dossier à payer", () => {
    const vue: VueDossier = {
      genre: "dossier",
      reference: "DAL-TEST2345",
      type: "INDIVIDUELLE",
      payeurNom: "Exemple",
      payeurPrenoms: "Testeur",
      statut: "EN_ATTENTE_PAIEMENT",
      montantTotalFcfa: 25_000,
      participants: [
        {
          id: "a",
          nom: "Exemple",
          prenoms: "Testeur",
          qualite: "ROTARIEN",
          formule: "SIMPLE",
          tarifFcfa: 25_000,
          tailleTshirt: "M",
          jourArrivee: "JEUDI",
          modeTransport: "AUTRE",
          hebergement: "NON_DECIDE",
          besoinNavette: false,
          sortieAgroforesterie: false,
          apresMidiBogats: false,
        },
      ],
      paiements: [],
    };
    const props = { email: "testeur@example.test", onChangement: () => {} };
    expect(rendre(Participants, { ...props, vue })).toContain("Changer la formule");
    expect(rendre(Participants, { ...props, vue: { ...vue, statut: "PAYE" } })).not.toContain(
      "Changer la formule",
    );
  });
});
