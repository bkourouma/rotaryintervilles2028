// Chaque action et lecture des entreprises : cas permis et refusé.
import {
  administrateur,
  contactSponsor,
  demandePartenariat,
  entreprise,
  habiliteSponsoring,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/sponsors/export/route";
import { db } from "@/server/db";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import * as actionsEntreprises from "@/server/sponsors/actions/entreprises";
import * as actionsHabilitations from "@/server/sponsors/actions/habilitations";
import * as actionsImport from "@/server/sponsors/actions/import";
import { cleRelance } from "@/server/sponsors/constantes";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ACCES_REFUSE = { ok: false, erreurs: { _global: ["Accès refusé."] } };
const REFUS = { ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } };

beforeEach(viderSponsors);

async function jeu() {
  const admin = await administrateur();
  const { id: entrepriseId } = await entreprise({
    creeParId: admin.id,
    raisonSociale: "SECRET Société Fictive",
  });
  const { id: contactId } = await contactSponsor({ entrepriseId, nom: "SECRET contact" });
  const { id: demandeId } = await demandePartenariat({ organisation: "SECRET demande" });
  const cible = await sansCommission();
  return { admin, entrepriseId, contactId, demandeId, compteId: cible.id };
}
type Jeu = Awaited<ReturnType<typeof jeu>>;

const OUVERTES: [string, (j: Jeu) => Promise<unknown>][] = [
  ["creerEntreprise", () => actionsEntreprises.creerEntreprise({ raisonSociale: "Nouvelle Fictive" })],
  ["modifierEntreprise", (j) => actionsEntreprises.modifierEntreprise({ entrepriseId: j.entrepriseId, secteur: "Secteur fictif" })],
  ["changerEtapeEntreprise", (j) => actionsEntreprises.changerEtapeEntreprise({ entrepriseId: j.entrepriseId, etape: "CONTACTE" })],
  ["ajouterContactSponsor", (j) => actionsEntreprises.ajouterContactSponsor({ entrepriseId: j.entrepriseId, nom: "Contact Fictif" })],
  ["modifierContactSponsor", (j) => actionsEntreprises.modifierContactSponsor({ contactId: j.contactId, fonction: "Fonction fictive" })],
  ["supprimerContactSponsor", (j) => actionsEntreprises.supprimerContactSponsor(j.contactId)],
  ["convertirDemandePartenariat", (j) => actionsEntreprises.convertirDemandePartenariat({ demandeId: j.demandeId })],
  ["listerDemandesNonConverties", () => actionsEntreprises.listerDemandesNonConverties()],
  ["listerEntreprises", () => actionsEntreprises.listerEntreprises()],
  ["lireEntreprise", (j) => actionsEntreprises.lireEntreprise(j.entrepriseId)],
  ["listerPorteursSponsoring", () => actionsEntreprises.listerPorteursSponsoring()],
  ["importerEntreprises", () => actionsImport.importerEntreprises({ contenu: "Importée Fictive" })],
];

const RESERVEES: [string, (j: Jeu) => Promise<unknown>][] = [
  ["accorderSponsoring", (j) => actionsHabilitations.accorderSponsoring(j.compteId)],
  ["retirerSponsoring", (j) => actionsHabilitations.retirerSponsoring(j.compteId)],
  ["listerHabilitationsSponsoring", () => actionsHabilitations.listerHabilitationsSponsoring()],
];

const TOUTES = [...OUVERTES, ...RESERVEES];

it("couvre toutes les actions du module des entreprises", () => {
  const exportees = [actionsEntreprises, actionsHabilitations, actionsImport].flatMap(Object.keys);
  expect(TOUTES.map(([nom]) => nom).sort()).toEqual(exportees.sort());
});

const photographier = async () => ({
  entreprises: await db.entreprise.findMany(),
  contacts: await db.contactSponsor.findMany(),
  conversions: await db.conversionDemande.findMany(),
  changements: await db.changementEtape.findMany(),
  habilites: await db.compteComite.findMany({ where: { sponsoring: true } }),
  journal: await db.journalAudit.count(),
});

const REFUSES = [
  { cas: "sans session", attendu: ACCES_REFUSE, ouvrir: async () => seDeconnecter() },
  {
    cas: "compte désactivé",
    attendu: ACCES_REFUSE,
    ouvrir: async () => {
      const compte = await habiliteSponsoring();
      await seConnecter(compte);
      await db.compteComite.update({ where: { id: compte.id }, data: { actif: false } });
    },
  },
  { cas: "compte simple", attendu: REFUS, ouvrir: async () => seConnecter(await sansCommission()) },
  { cas: "trésorier", attendu: REFUS, ouvrir: async () => seConnecter(await tresorier()) },
  {
    cas: "responsable de la commission Sponsoring",
    attendu: REFUS,
    ouvrir: async () => seConnecter(await responsable("sponsoring-partenariats")),
  },
];

describe.each(REFUSES)("$cas", ({ ouvrir, attendu }) => {
  it.each(TOUTES)("%s refuse, sans aucune donnée ni écriture", async (_nom, appeler) => {
    const j = await jeu();
    await ouvrir();
    const avant = await photographier();
    // La réponse exacte : ni entreprise ni contact.
    await expect(appeler(j)).resolves.toEqual(attendu);
    expect(await photographier()).toEqual(avant);
  });

  it("l'export est refusé sans donnée", async () => {
    await jeu();
    await ouvrir();
    const reponse = await GET(new Request("http://localhost/api/sponsors/export"));
    expect(reponse.status).toBe(attendu === ACCES_REFUSE ? 401 : 403);
    expect(reponse.headers.get("content-disposition")).toBeNull();
    expect(await reponse.text()).not.toContain("SECRET");
    expect(await db.journalAudit.count()).toBe(0);
  });
});

describe.each([
  { cas: "administrateur", ouvrir: (j: Jeu) => seConnecter(j.admin) },
  { cas: "habilité", ouvrir: async () => seConnecter(await habiliteSponsoring()) },
])("$cas", ({ ouvrir }) => {
  it.each(OUVERTES)("%s est permis", async (_nom, appeler) => {
    const j = await jeu();
    await ouvrir(j);
    await expect(appeler(j)).resolves.toMatchObject({ ok: true });
  });
});

describe("habilitation", () => {
  it.each(RESERVEES)("%s : un habilité non administrateur est refusé", async (_nom, appeler) => {
    const j = await jeu();
    await seConnecter(await habiliteSponsoring());
    await expect(appeler(j)).resolves.toEqual(REFUS);
  });

  it("l'administrateur accorde puis retire, avec trace et liste", async () => {
    const j = await jeu();
    await seConnecter(j.admin);
    await expect(actionsHabilitations.accorderSponsoring(j.compteId)).resolves.toEqual({ ok: true });
    await expect(actionsHabilitations.accorderSponsoring(j.compteId)).resolves.toEqual({ ok: true });
    const liste = await actionsHabilitations.listerHabilitationsSponsoring();
    expect(liste.ok && liste.comptes.find((c) => c.compteId === j.compteId)?.sponsoring).toBe(true);
    await expect(actionsHabilitations.retirerSponsoring(j.compteId)).resolves.toEqual({ ok: true });
    const journal = await db.journalAudit.findMany({ orderBy: { createdAt: "asc" } });
    expect(journal.map((l) => [l.action, l.cible, l.acteur])).toEqual([
      ["SPONSORING_ACCORDE", j.compteId, j.admin.id],
      ["SPONSORING_RETIRE", j.compteId, j.admin.id],
    ]);
  });

  it("refuse d'habiliter un compte désactivé ou inconnu", async () => {
    await seConnecter(await administrateur());
    const inactif = await sansCommission({ actif: false });
    await expect(actionsHabilitations.accorderSponsoring(inactif.id)).resolves.toEqual({
      ok: false,
      erreurs: { compteId: ["Ce compte est désactivé."] },
    });
    await expect(actionsHabilitations.accorderSponsoring("inconnu")).resolves.toEqual({
      ok: false,
      erreurs: { compteId: ["Compte introuvable."] },
    });
  });

  it.each([
    { role: "MEMBRE" as const, restantes: ["AUTRE"] },
    { role: "ADMINISTRATEUR" as const, restantes: ["AUTRE", "RELANCE"] },
  ])("au retrait ($role), les notifications de relance restantes", async ({ role, restantes }) => {
    const admin = await administrateur();
    const cible = await habiliteSponsoring({ role });
    const temoin = await habiliteSponsoring();
    const relance = cleRelance("echange-fictif", "2027-01-01");
    for (const [compteId, cle, texte] of [
      [cible.id, relance, "RELANCE"],
      [cible.id, "AUTRE:fictive", "AUTRE"],
      [temoin.id, relance, "RELANCE"],
    ]) {
      await db.notification.create({
        data: { compteId, cle, texte, type: "ECHEANCE_PROCHE" },
      });
    }
    await seConnecter(admin);
    await actionsHabilitations.retirerSponsoring(cible.id);
    const lire = async (compteId: string) =>
      (await db.notification.findMany({ where: { compteId } })).map((n) => n.texte).sort();
    expect(await lire(cible.id)).toEqual(restantes);
    expect(await lire(temoin.id)).toEqual(["RELANCE"]);
  });
});
