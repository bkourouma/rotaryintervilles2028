import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ActionAnnulation, ActionsPaiement } from "@/components/admin/ActionsPaiement";
import { Coque } from "@/components/admin/Coque";
import { FAITS_INSCRIPTIONS } from "@/components/admin/faitsInscriptions";
import { FichePaiement } from "@/components/admin/FichePaiement";
import {
  estAdministrateur,
  exigerCompte,
  exigerResultat,
  sessionRefusee,
} from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { navigationPour } from "@/components/admin/navigation";
import { etatCourant } from "@/components/admin/navigation.courant";
import {
  soumettreAnnulation,
  soumettreRefus,
  soumettreReverification,
  soumettreValidation,
} from "@/components/admin/soumissionsPaiement";
import { consommerTemoin } from "@/components/admin/temoin";
import * as moteur from "@/server/actions/admin";
import type { PaiementAVerifier } from "@/server/admin/paiements";
import { compteConnecte, type CompteConnecte } from "@/server/auth/garde";
import { MOTIF_DECLARATION, PAIEMENT_DEJA_TRAITE } from "@/server/paiement/transitions";
import type { RoleComite, StatutDossier } from "@/server/validation/constantes";

const cookie = vi.hoisted(() => ({
  session: undefined as string | undefined,
  temoin: undefined as string | undefined,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => {
      const value = { comite_session: cookie.session, comite_temoin: cookie.temoin }[nom];
      return value === undefined ? undefined : { name: nom, value };
    },
    set: (nom: string, valeur: string) => {
      if (nom === "comite_temoin") cookie.temoin = valeur;
    },
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  usePathname: () => "/admin/paiements",
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));
vi.mock("@/server/auth/garde", () => ({ compteConnecte: vi.fn() }));
vi.mock("@/server/actions/session", () => ({ deconnecterComite: vi.fn() }));
vi.mock("@/server/actions/admin", () => ({
  validerPaiement: vi.fn(),
  refuserPaiement: vi.fn(),
  reverifierPaiement: vi.fn(),
  annulerParReference: vi.fn(),
}));

const compte = (role: RoleComite): CompteConnecte => ({
  acteur: "compte-essai",
  nom: "Compte d’essai",
  role,
});
const sansSession = { ok: false as const, erreurs: { _global: ["Accès refusé."] } };
const sansDroit = {
  ok: false as const,
  erreurs: { _global: ["Cette opération est réservée aux administrateurs du comité."] },
};

function formulaire(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
}

beforeEach(() => {
  vi.clearAllMocks();
  cookie.session = undefined;
  cookie.temoin = undefined;
});

describe("exigerCompte", () => {
  it("rend le compte connecté", async () => {
    vi.mocked(compteConnecte).mockResolvedValue(compte("MEMBRE"));
    await expect(exigerCompte()).resolves.toMatchObject({ role: "MEMBRE" });
  });

  it("mène à la connexion, sans motif si aucune session n’a existé", async () => {
    vi.mocked(compteConnecte).mockResolvedValue(null);
    await expect(exigerCompte()).rejects.toThrow(/^REDIRECTION \/admin\/connexion$/);
  });

  it("dit que la session a expiré si son cookie est refusé", async () => {
    vi.mocked(compteConnecte).mockResolvedValue(null);
    cookie.session = "jeton-refuse";
    await expect(exigerCompte()).rejects.toThrow("REDIRECTION /admin/connexion?motif=expiree");
  });
});

describe("refus du moteur", () => {
  it("distingue l’absence de session de l’absence de droits", () => {
    expect(sessionRefusee(sansSession)).toBe(true);
    expect(sessionRefusee(sansDroit)).toBe(false);
    expect(sessionRefusee({ ok: true })).toBe(false);
  });

  it("ne laisse passer que les lectures réussies", () => {
    expect(exigerResultat({ ok: true, total: 3 })).toEqual({ ok: true, total: 3 });
    expect(() => exigerResultat(sansSession)).toThrow("motif=expiree");
    expect(() => exigerResultat(sansDroit)).toThrow("Lecture refusée");
  });

  it("revient à la dernière page quand la page demandée n’existe plus", async () => {
    const lister = vi.fn(async (page: number) => ({
      ok: true as const,
      elements: page === 1 ? ["a"] : [],
      total: 1,
      page,
      parPage: 10,
      pages: 1,
    }));
    await expect(lireListe(2, lister)).resolves.toMatchObject({ page: 1, elements: ["a"] });
    expect(lister).toHaveBeenCalledTimes(2);
  });
});

describe("navigation selon le rôle", () => {
  const adresses = (role: RoleComite) => {
    const { principaux, secondaires } = navigationPour(role);
    return [...principaux, ...secondaires].map(({ href }) => href);
  };
  const rendre = (role: RoleComite, aVerifier: number | null = 0) =>
    renderToStaticMarkup(
      Coque({
        compte: compte(role),
        nombres: { aVerifier, nonLues: null, aApprouver: null },
        children: "contenu",
      }),
    );

  it("réserve les comptes aux administrateurs", () => {
    expect(estAdministrateur(compte("ADMINISTRATEUR"))).toBe(true);
    expect(estAdministrateur(compte("MEMBRE"))).toBe(false);
    expect(adresses("ADMINISTRATEUR")).toContain("/admin/comptes");
    expect(adresses("MEMBRE")).not.toContain("/admin/comptes");
    expect(adresses("MEMBRE")).toHaveLength(adresses("ADMINISTRATEUR").length - 2);
    // Sans habilitation « sponsoring », les demandes de partenariat aussi sont retirées.
    expect(adresses("MEMBRE")).not.toContain("/admin/partenariats");
  });

  it("n’écrit pas le lien des comptes dans la page d’un membre", () => {
    expect(rendre("MEMBRE")).not.toContain("/admin/comptes");
    expect(rendre("ADMINISTRATEUR")).toContain("/admin/comptes");
  });

  it("affiche le nom, le rôle et le nombre de paiements à vérifier", () => {
    const page = rendre("MEMBRE", 12);
    expect(page).toContain("Compte d’essai");
    expect(page).toContain("Membre");
    expect(page).toMatch(/12<span[^>]*> à vérifier/);
    expect(rendre("MEMBRE", 0)).not.toContain("à vérifier");
    expect(rendre("MEMBRE", null)).not.toContain("à vérifier");
  });

  it("marque la page courante et la rubrique d’une fiche", () => {
    expect(etatCourant("/admin/paiements", "/admin/paiements")).toBe("page");
    expect(etatCourant("/admin/dossiers", "/admin/dossiers/DAL-ABCD2345")).toBe("true");
    expect(etatCourant("/admin", "/admin/dossiers")).toBeUndefined();
    expect(etatCourant("/admin/comptes", "/admin/comptes-rendus")).toBeUndefined();
  });
});

describe("actions proposées", () => {
  const retour = "/admin/dossiers/DAL-ABCD2345";
  const actions = (
    paiement: Partial<Parameters<typeof ActionsPaiement>[0]["paiement"]>,
    statut: StatutDossier = "PAIEMENT_A_VERIFIER",
  ) =>
    renderToStaticMarkup(
      ActionsPaiement({
        paiement: {
          id: "p1",
          statut: "A_VERIFIER",
          prestataire: "DECLARE",
          montantFcfa: 70_000,
          montantRecuFcfa: null,
          ...paiement,
        },
        inscription: { reference: "DAL-ABCD2345", statut, montantFcfa: 70_000 },
        retour,
      }),
    );
  const annulation = (statut: StatutDossier) =>
    renderToStaticMarkup(
      ActionAnnulation({
        inscription: { reference: "DAL-ABCD2345", statut, montantFcfa: 70_000 },
        paiementsAVerifier: 1,
        retour,
      }),
    );

  it("propose de valider ou de refuser un paiement à vérifier", () => {
    const rendu = actions({});
    expect(rendu).toContain("Confirmer la validation");
    expect(rendu).toContain("Confirmer le refus");
    expect(rendu).toContain("Le payeur lira ce motif");
  });

  it("ne propose pas de valider un paiement insuffisant", () => {
    const rendu = actions({ prestataire: "CINETPAY", montantRecuFcfa: 40_000 });
    expect(rendu).not.toContain("Confirmer la validation");
    expect(rendu).toContain("Confirmer le refus");
    expect(rendu).toContain("le refus ne la rembourse pas");
  });

  it("annonce un remboursement à étudier sur une inscription payée", () => {
    expect(actions({}, "PAYE")).toContain("remboursement à étudier");
  });

  it("ne revérifie qu’un paiement en ligne resté sans réponse", () => {
    expect(actions({ statut: "INITIE", prestataire: "CINETPAY" })).toContain(
      "Interroger le prestataire",
    );
    expect(actions({ statut: "INITIE", prestataire: "SIMULATION" })).toBe("");
    expect(actions({ statut: "CONFIRME" })).toBe("");
    expect(actions({ statut: "ECHOUE", prestataire: "CINETPAY" })).toBe("");
  });

  it("n’annule qu’une inscription non payée", () => {
    expect(annulation("EN_ATTENTE_PAIEMENT")).toContain("Confirmer l’annulation");
    expect(annulation("PAIEMENT_A_VERIFIER")).toContain("encore à vérifier");
    expect(annulation("PAYE")).not.toContain("<form");
    expect(annulation("PAYE")).toContain("elle ne s’annule pas");
    expect(annulation("ANNULE")).not.toContain("<form");
  });
});

describe("fiche d’un paiement à vérifier", () => {
  const fiche = (
    paiement: Partial<PaiementAVerifier> = {},
    statut: StatutDossier = "PAIEMENT_A_VERIFIER",
  ) =>
    renderToStaticMarkup(
      FichePaiement({
        paiement: {
          id: "p1",
          prestataire: "DECLARE",
          moyen: "WAVE",
          montantFcfa: 70_000,
          montantRecuFcfa: null,
          motifVerification: MOTIF_DECLARATION,
          referenceDeclaree: "ESSAI-1",
          referencePrestataire: null,
          createdAt: new Date("2027-03-03T14:05:00Z"),
          cible: {
            genre: "DOSSIER",
            reference: "DAL-ABCD2345",
            libelle: "Payeur Fictif",
            statut,
            montantAttenduFcfa: 70_000,
          },
          ...paiement,
        },
        retour: "/admin/paiements",
      }),
    );

  it("porte l’ancre du tableau de bord, une seule fois", () => {
    expect(fiche().match(/id="paiement-p1"/g)).toHaveLength(1);
    expect(fiche({ cible: null })).toContain('id="paiement-p1"');
  });

  it("donne un seul montant quand tout concorde, sans répéter ce qui va de soi", () => {
    const rendu = fiche();
    expect(rendu).toContain("à comparer au relevé");
    expect(rendu).toContain("Valider");
    expect(rendu).not.toContain("Demandé");
    expect(rendu).not.toContain("Non communiqué");
    expect(rendu).not.toContain("Paiement à vérifier");
    expect(rendu).not.toContain("rapprocher du relevé");
  });

  it("détaille les trois montants dès qu’ils diffèrent", () => {
    const insuffisant = fiche({ prestataire: "CINETPAY", montantRecuFcfa: 40_000 });
    for (const texte of ["Attendu", "Demandé", "Reçu", "Il manque", "ne peut pas être validé"]) {
      expect(insuffisant).toContain(texte);
    }
    expect(insuffisant).not.toContain("Confirmer la validation");
    expect(fiche({ montantFcfa: 80_000 })).toContain("Trop-perçu");
  });

  it("signale une inscription déjà payée ou annulée", () => {
    expect(fiche({}, "PAYE")).toContain("Inscription déjà payée");
    expect(fiche({}, "ANNULE")).toContain("Inscription annulée");
  });

  it("garde du motif ce qui est propre à ce paiement", () => {
    const rendu = fiche({
      motifVerification: `${MOTIF_DECLARATION} Référence déjà déclarée pour 1 autre(s) paiement(s).`,
    });
    expect(rendu).toContain("Référence déjà déclarée");
    expect(rendu).not.toContain("Paiement déclaré par le payeur");
  });
});

describe("formulaires de paiement", () => {
  const retour = "/admin/paiements?page=2";
  const RETOUR = /^REDIRECTION \/admin\/paiements\?page=2$/;

  beforeEach(() => void vi.mocked(compteConnecte).mockResolvedValue(compte("MEMBRE")));

  it("annonce une validation sur la page d’origine", async () => {
    vi.mocked(moteur.validerPaiement).mockResolvedValue({ ok: true, reference: "DAL-ABCD2345" });
    await expect(
      soumettreValidation({}, formulaire({ paiementId: "p1", retour })),
    ).rejects.toThrow(RETOUR);
    expect(await consommerTemoin("compte-essai")).toMatchObject({
      fait: FAITS_INSCRIPTIONS["paiement-valide"],
      reference: "DAL-ABCD2345",
    });
    expect(moteur.validerPaiement).toHaveBeenCalledWith("p1");
  });

  it("ne sort jamais de l’espace du comité", async () => {
    vi.mocked(moteur.validerPaiement).mockResolvedValue({ ok: true, reference: "DAL-ABCD2345" });
    await expect(
      soumettreValidation({}, formulaire({ paiementId: "p1", retour: "//ailleurs.example" })),
    ).rejects.toThrow(/^REDIRECTION \/admin$/);
  });

  it("rend le motif saisi avec l’erreur", async () => {
    const erreurs = { motif: ["Saisissez au plus 500 caractères."] };
    vi.mocked(moteur.refuserPaiement).mockResolvedValue({ ok: false, erreurs });
    await expect(
      soumettreRefus({}, formulaire({ paiementId: "p1", motif: "Versement absent", retour })),
    ).resolves.toEqual({
      erreurs,
      valeurs: { motif: "Versement absent" },
      listes: { motif: ["Versement absent"] },
    });
    expect(moteur.refuserPaiement).toHaveBeenCalledWith("p1", "Versement absent");
  });

  it("relit la page quand un autre membre a déjà décidé", async () => {
    vi.mocked(moteur.validerPaiement).mockResolvedValue({
      ok: false,
      erreurs: { _global: [PAIEMENT_DEJA_TRAITE] },
    });
    await expect(
      soumettreValidation({}, formulaire({ paiementId: "p1", retour })),
    ).rejects.toThrow(RETOUR);
    expect(await consommerTemoin("compte-essai")).toMatchObject({
      fait: FAITS_INSCRIPTIONS["paiement-deja-traite"],
    });
  });

  it("mène à la connexion si la session est coupée pendant l’action", async () => {
    vi.mocked(moteur.annulerParReference).mockResolvedValue(sansSession);
    await expect(
      soumettreAnnulation({}, formulaire({ reference: "DAL-ABCD2345", retour })),
    ).rejects.toThrow("REDIRECTION /admin/connexion?motif=expiree");
    expect(cookie.temoin).toBeUndefined();
  });

  it.each([
    ["INITIE", "paiement-reverifie-en-attente"],
    ["A_VERIFIER", "paiement-reverifie-a-verifier"],
    ["CONFIRME", "paiement-reverifie-confirme"],
    ["ECHOUE", "paiement-reverifie-echoue"],
  ] as const)("annonce l’état relu %s", async (statut, code) => {
    vi.mocked(moteur.reverifierPaiement).mockResolvedValue({
      ok: true,
      reference: "CLB-ABCD2345",
      statut,
    });
    await expect(
      soumettreReverification({}, formulaire({ paiementId: "p1", retour })),
    ).rejects.toThrow(RETOUR);
    expect(await consommerTemoin("compte-essai")).toMatchObject({
      fait: FAITS_INSCRIPTIONS[code],
      reference: "CLB-ABCD2345",
    });
  });
});
