import {
  activite,
  administrateur,
  compteRendu,
  jalon,
  membre,
  pieceJointe,
  profilDe,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderProjet,
} from "./helpers";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/projet/export/activites/route";
import { db } from "@/server/db";
import { modifierActivite } from "@/server/projet/actions/activites";
import {
  lireActivite,
  lireCalendrier,
  lireJalons,
  lireMesActivites,
  lireTableauCommission,
  lireTableauDeBord,
  listerActivitesVisibles,
  listerComptesAffectables,
  rechercherActivites,
} from "@/server/projet/actions/lectures";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { activitesVisibles } from "@/server/projet/lectures/activites";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  await viderProjet();
  // Seule l'horloge est figée : la base et les sessions gardent leurs minuteries.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-10T12:00:00Z") });
});
afterEach(() => vi.useRealTimers());

async function decor() {
  const chef = await responsable("transport", { nom: "Chef Transport" });
  const equipier = await membre("transport", { nom: "Équipier Transport" });
  const auteurId = chef.id;
  return { chef, equipier, auteurId };
}

function valeur<T extends { ok: boolean }>(resultat: T) {
  if (!resultat.ok) throw new Error(JSON.stringify(resultat));
  return resultat as Extract<T, { ok: true }>;
}

const titres = (liste: { titre: string }[]) => liste.map(({ titre }) => titre);

const exporter = (requete = "") =>
  GET(new Request(`http://localhost/api/projet/export/activites${requete}`));

describe("sans session", () => {
  it("refuse toutes les lectures et l'export", async () => {
    for (const lecture of [
      lireMesActivites(),
      lireTableauCommission("transport"),
      lireCalendrier({ du: "2027-03-01", au: "2027-03-31" }),
      lireTableauDeBord(),
      rechercherActivites(),
      listerActivitesVisibles(),
      lireActivite("x"),
      lireJalons(),
      listerComptesAffectables("transport"),
    ]) {
      await expect(lecture).resolves.toMatchObject({ ok: false });
    }
    expect((await exporter()).status).toBe(401);
    expect(await db.jalon.count()).toBe(0);
  });

  it("refuse un compte désactivé", async () => {
    const inactif = await membre("transport", { actif: false });
    await seConnecter(inactif);
    await expect(lireTableauDeBord()).resolves.toMatchObject({ ok: false });
    expect((await exporter()).status).toBe(401);
    seDeconnecter();
  });
});

describe("mes activités et tableau de commission", () => {
  it("trie par retard, échéance puis priorité", async () => {
    const { equipier, auteurId } = await decor();
    const mien = { auteurId, responsableId: equipier.id };
    await activite({ ...mien, titre: "Sans date", priorite: "CRITIQUE" });
    await activite({ ...mien, titre: "Plus tard", echeance: "2027-04-01" });
    await activite({ ...mien, titre: "Proche basse", echeance: "2027-03-12", priorite: "BASSE" });
    await activite({ ...mien, titre: "Proche haute", echeance: "2027-03-12", priorite: "HAUTE" });
    await activite({ auteurId, participants: [equipier.id], titre: "Retard", echeance: "2027-03-09" });
    await activite({ ...mien, titre: "Aujourd'hui", echeance: "2027-03-10" });
    await activite({ ...mien, titre: "Close", statut: "TERMINEE", echeance: "2027-01-01" });
    await activite({ auteurId, titre: "Pas à moi" });
    await activite({ ...mien, titre: "Commission quittée", commission: "finances" });
    await seConnecter(equipier);

    const { activites } = valeur(await lireMesActivites());
    expect(titres(activites)).toEqual([
      "Retard",
      "Aujourd'hui",
      "Proche haute",
      "Proche basse",
      "Plus tard",
      "Sans date",
    ]);
    expect(activites[0].enRetard).toBe(true);
    expect(activites[1].enRetard).toBe(false);
    expect(activites[0].participants).toEqual([{ id: equipier.id, nom: "Équipier Transport" }]);

    const avecCloses = valeur(await lireMesActivites({ inclureCloses: true }));
    expect(titres(avecCloses.activites).at(-1)).toBe("Close");
  });

  it("groupe par statut et refuse une commission invisible", async () => {
    const { equipier, auteurId } = await decor();
    await activite({ auteurId, titre: "A", statut: "EN_COURS" });
    await activite({ auteurId, titre: "B", statut: "BLOQUEE", motifBlocage: "Motif fictif" });
    await seConnecter(equipier);

    const tableau = valeur(await lireTableauCommission("transport"));
    expect(tableau.colonnes.map((c) => [c.statut, titres(c.activites)])).toEqual([
      ["A_FAIRE", []],
      ["EN_COURS", ["A"]],
      ["BLOQUEE", ["B"]],
      ["TERMINEE", []],
      ["ANNULEE", []],
    ]);
    expect(tableau.droits.creer).toBe(false);
    await expect(lireTableauCommission("finances")).resolves.toEqual({
      ok: false,
      erreurs: { _global: [DROITS_INSUFFISANTS] },
    });
  });
});

describe("comptes affectables", () => {
  it("donne les seuls comptes actifs affectables, à qui peut créer l'activité", async () => {
    const { chef, equipier } = await decor();
    const admin = await administrateur({ nom: "Admin Fictif" });
    await membre("transport", { nom: "Parti Transport", actif: false });
    await membre("finances", { nom: "Membre Finances" });
    await sansCommission();
    await seConnecter(chef);

    await expect(listerComptesAffectables("transport")).resolves.toEqual({
      ok: true,
      comptes: [admin, chef, equipier].map(({ id, nom }) => ({ id, nom })),
    });
    const refus = { ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } };
    await expect(listerComptesAffectables("finances")).resolves.toEqual(refus);
    await expect(listerComptesAffectables("inconnue")).resolves.toMatchObject({
      ok: false,
      erreurs: { commission: expect.any(Array) },
    });

    await seConnecter(equipier);
    await expect(listerComptesAffectables("transport")).resolves.toEqual(refus);
  });
});

describe("calendrier", () => {
  it("retient les bornes, les jalons datés et les seules réunions visibles", async () => {
    const { equipier, auteurId } = await decor();
    await activite({ auteurId, titre: "Premier jour", echeance: "2027-03-01" });
    await activite({ auteurId, titre: "Dernier jour", echeance: "2027-03-31" });
    await activite({ auteurId, titre: "À cheval", dateDebut: "2027-02-01", echeance: "2027-05-01" });
    await activite({ auteurId, titre: "Début seul", dateDebut: "2027-03-15" });
    await activite({ auteurId, titre: "Avant", echeance: "2027-02-28" });
    await activite({ auteurId, titre: "Après", dateDebut: "2027-04-01" });
    await activite({ auteurId, titre: "Annulée", echeance: "2027-03-05", statut: "ANNULEE" });
    await activite({ auteurId, titre: "Invisible", echeance: "2027-03-05", commission: "finances" });
    await jalon({ titre: "Mois fictif", precision: "MOIS", echeance: "2027-03" });
    await jalon({ titre: "Sans date fictif" });
    await jalon({ titre: "Annulé fictif", precision: "JOUR", echeance: "2027-03-02", statut: "ANNULE" });
    await compteRendu({ auteurId, titre: "Réunion transport", commission: "transport" });
    await compteRendu({ auteurId, titre: "Plénière validée", statut: "VALIDE", date: "2027-03-31" });
    await compteRendu({ auteurId, titre: "Plénière brouillon" });
    await compteRendu({ auteurId, titre: "Réunion finances", commission: "finances" });
    await seConnecter(equipier);

    const vue = valeur(await lireCalendrier({ du: "2027-03-01", au: "2027-03-31" }));
    expect(titres(vue.activites).sort()).toEqual(
      ["Premier jour", "Dernier jour", "À cheval", "Début seul"].sort(),
    );
    expect(titres(vue.jalons)).toEqual(["Mois fictif"]);
    expect(titres(vue.reunions)).toEqual(["Réunion transport", "Plénière validée"]);

    await expect(lireCalendrier({ du: "2027-03-02", au: "2027-03-01" })).resolves.toMatchObject({
      ok: false,
      erreurs: { au: expect.any(Array) },
    });
  });
});

describe("tableau de bord", () => {
  it("donne des nombres exacts, sans titre invisible ni montant", async () => {
    const { equipier, auteurId } = await decor();
    await activite({ auteurId, titre: "Visible en retard", echeance: "2027-03-01", avancement: 20 });
    await activite({ auteurId, titre: "Visible terminée", statut: "TERMINEE", avancement: 60 });
    await activite({ auteurId, titre: "Visible annulée", statut: "ANNULEE", avancement: 90 });
    await activite({
      auteurId,
      titre: "SECRET finances",
      commission: "finances",
      statut: "BLOQUEE",
      motifBlocage: "SECRET motif",
      echeance: "2027-03-01",
      avancement: 40,
    });
    await seConnecter(equipier);

    const tableau = valeur(await lireTableauDeBord());
    expect(tableau.global).toMatchObject({ total: 4, enRetard: 2, bloquees: 1, avancement: 53 });
    const pole = tableau.poles.find((p) => p.pole === "logistique-exploitation-securite")!;
    expect(pole).toMatchObject({ total: 3, enRetard: 1, bloquees: 0, avancement: 60 });
    expect(pole.commissions.find((c) => c.commission === "transport")?.parStatut).toEqual({
      A_FAIRE: 1,
      EN_COURS: 0,
      BLOQUEE: 0,
      TERMINEE: 1,
      ANNULEE: 1,
    });
    expect(pole.commissions.find((c) => c.commission === "logistique-technique")).toMatchObject({
      total: 0,
      avancement: null,
    });
    expect(titres(tableau.activitesEnRetard)).toEqual(["Visible en retard"]);
    expect(tableau.activitesBloquees).toEqual([]);
    expect(tableau.compteARebours).toEqual({
      mois: "2028-02",
      libelle: "février 2028",
      moisRestants: 11,
    });
    // La feuille de route est initialisée ; les étapes passées et sans date sont écartées.
    expect(tableau.prochainsJalons.map((j) => j.libelleEcheance)).toEqual([
      "novembre 2027",
      "février 2028",
    ]);
    const brut = JSON.stringify(tableau);
    expect(brut).not.toContain("SECRET");
    expect(brut).not.toMatch(/fcfa|montant/i);

    await seConnecter(await sansCommission());
    const vide = valeur(await lireTableauDeBord());
    expect(vide.global.total).toBe(4);
    expect(vide.activitesEnRetard).toEqual([]);
    expect(JSON.stringify(vide)).not.toContain("Visible");
  });
});

describe("recherche et filtres", () => {
  it("combine les filtres, ignore casse et accents, pagine et reste dans le visible", async () => {
    const { chef, equipier, auteurId } = await decor();
    await activite({
      auteurId,
      titre: "Réserver les navettes",
      responsableId: equipier.id,
      priorite: "HAUTE",
      echeance: "2027-03-05",
      etiquettes: [{ cle: "vehicules", libelle: "Véhicules" }],
    });
    await activite({ auteurId, titre: "Autre", description: "Des NAVETTES aussi", echeance: "2027-04-01" });
    await activite({ auteurId, titre: "Troisième", statut: "EN_COURS" });
    await activite({ auteurId, titre: "Navettes cachées", commission: "finances" });
    await seConnecter(chef);

    const chercher = async (filtres: object) =>
      titres(valeur(await rechercherActivites(filtres)).elements);
    expect(await chercher({ texte: "navettes" })).toEqual(["Réserver les navettes", "Autre"]);
    expect(await chercher({ responsableId: equipier.id })).toEqual(["Réserver les navettes"]);
    expect(await chercher({ priorite: "HAUTE", etiquette: "VEHICULES" })).toEqual([
      "Réserver les navettes",
    ]);
    expect(await chercher({ statut: "EN_COURS" })).toEqual(["Troisième"]);
    expect(await chercher({ echeanceDu: "2027-04-01", echeanceAu: "2027-04-01" })).toEqual(["Autre"]);
    expect(await chercher({ enRetard: true })).toEqual(["Réserver les navettes"]);
    expect(await chercher({ commission: "finances" })).toEqual([]);

    const page = valeur(await rechercherActivites({ page: 2, parPage: 2 }));
    expect(page).toMatchObject({ total: 3, pages: 2, page: 2 });
    expect(titres(page.elements)).toEqual(["Troisième"]);
  });
});

describe("détail et jalons", () => {
  it("rend l'historique lisible, les pièces non supprimées et les droits", async () => {
    const { chef, equipier, auteurId } = await decor();
    const etape = await jalon({ titre: "Étape fictive", commission: "transport" });
    const { id } = await activite({ auteurId, titre: "Détaillée" });
    const piece = await pieceJointe({ auteurId, activiteId: id });
    await pieceJointe({ auteurId, activiteId: id, supprimeeLe: new Date(), nomOrigine: "retiree.pdf" });
    await db.actionDecidee.create({
      data: {
        libelle: "Action fictive",
        ordre: 1,
        activiteId: id,
        compteRenduId: (await compteRendu({ auteurId, titre: "Plénière brouillon" })).id,
      },
    });
    await seConnecter(chef);
    valeur(
      await modifierActivite({
        id,
        responsableId: equipier.id,
        participantIds: [chef.id],
        jalonId: etape.id,
        echeance: "2027-03-01",
        priorite: "HAUTE",
      }),
    );

    const detail = valeur(await lireActivite(id));
    const parChamp = Object.fromEntries(detail.historique.map((h) => [h.champ, h.apres]));
    expect(parChamp).toEqual({
      responsable: "Équipier Transport",
      participants: "Chef Transport",
      jalon: "Étape fictive",
      echeance: "1er mars 2027",
      priorite: "Haute",
    });
    expect(detail.piecesJointes.map((p) => p.id)).toEqual([piece.id]);
    expect(detail.jalon?.titre).toBe("Étape fictive");
    // Brouillon de plénière : invisible pour ce compte.
    expect(detail.compteRendu).toBeNull();
    expect(detail.droits).toMatchObject({ modifier: true, joindre: true, deplacerVers: [] });
    expect(detail.droits.statutsPermis).toContain("TERMINEE");
    expect(JSON.stringify(detail)).not.toMatch(/@example\.test|nomStockage|empreinte/);

    await seConnecter(equipier);
    const vueEquipier = valeur(await lireActivite(id));
    expect(vueEquipier.droits).toMatchObject({ modifier: false, cocherSousTaches: true });
    expect(vueEquipier.droits.statutsPermis).toEqual(["A_FAIRE", "EN_COURS", "BLOQUEE"]);
    expect(vueEquipier.piecesJointes[0].peutSupprimer).toBe(false);

    await seConnecter(await administrateur());
    expect(valeur(await lireActivite(id)).compteRendu?.titre).toBe("Plénière brouillon");

    await seConnecter(await membre("finances"));
    const introuvable = { ok: false, erreurs: { _global: ["Activité introuvable."] } };
    await expect(lireActivite(id)).resolves.toEqual(introuvable);
    await expect(lireActivite("inexistant")).resolves.toEqual(introuvable);
  });

  it("liste les jalons après initialisation, avec les droits", async () => {
    const { chef } = await decor();
    await jalon({ titre: "Jalon transport", commission: "transport" });
    await seConnecter(chef);
    const { jalons } = valeur(await lireJalons());
    expect(jalons.length).toBeGreaterThan(1);
    expect(jalons.find((j) => j.titre === "Jalon transport")?.droits).toEqual({
      gerer: true,
      supprimer: true,
    });
    expect(jalons.find((j) => j.libelleEcheance === "février 2028")).toMatchObject({
      nomCommission: "Transversal",
      droits: { gerer: false, supprimer: false },
    });
  });
});

describe("export CSV", () => {
  it("se limite au visible, applique les filtres, neutralise et journalise", async () => {
    const { equipier, auteurId } = await decor();
    await activite({ auteurId, titre: "=1+1", description: "@formule", echeance: "2027-03-05" });
    await activite({ auteurId, titre: "Autre", statut: "EN_COURS" });
    await activite({ auteurId, titre: "Cachée", commission: "finances" });
    await seConnecter(equipier);

    const reponse = await exporter();
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(reponse.headers.get("content-disposition")).toContain("daloa2028-activites-2027-03-10");
    // `text()` retire le BOM : on lit les octets.
    const octets = new Uint8Array(await reponse.arrayBuffer());
    expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const contenu = new TextDecoder().decode(octets);
    expect(contenu).toContain('"Commission";"Pôle";"Titre"');
    expect(contenu).toContain(`"'=1+1";"'@formule"`);
    expect(contenu).toContain('"05/03/2027"');
    expect(contenu).not.toContain("Cachée");

    const filtre = await (await exporter("?statut=EN_COURS&texte=autre")).text();
    expect(filtre).toContain('"Autre"');
    expect(filtre).not.toContain("=1+1");

    expect((await exporter("?statut=INCONNU")).status).toBe(400);

    const journal = await db.journalAudit.findMany({ where: { action: "EXPORT_CSV" } });
    expect(journal.map((j) => [j.acteur, j.cible])).toEqual([
      [equipier.id, "activites"],
      [equipier.id, "activites"],
    ]);
    expect(journal.map((j) => j.details).sort()).toEqual([
      "1 ligne(s) ; filtres : statut=EN_COURS, texte",
      "2 ligne(s) ; filtres : aucun",
    ]);
  });
});

describe("activités visibles d'un seul tenant", () => {
  async function scene() {
    const { chef, equipier, auteurId } = await decor();
    await activite({ auteurId, titre: "A pilotée", responsableId: equipier.id });
    await activite({
      auteurId,
      titre: "B suivie",
      participants: [equipier.id],
    });
    await activite({ auteurId, titre: "C libre" });
    await activite({
      auteurId,
      titre: "D ailleurs",
      commission: "protocole",
      responsableId: equipier.id,
    });
    return { chef, equipier };
  }

  it("rend ce que la recherche paginée rend, commissions invisibles exclues", async () => {
    const { chef } = await scene();
    await seConnecter(chef);
    const paginee = valeur(await rechercherActivites({ parPage: 100 }));
    const lue = valeur(await listerActivitesVisibles({ page: 3, parPage: 1 }));
    expect(lue.activites).toEqual(paginee.elements);
    expect(titres(lue.activites)).toEqual(["A pilotée", "B suivie", "C libre"]);
    expect(lue).toMatchObject({ total: 3, plafondAtteint: false });
  });

  it("filtre par participant, responsable compris, dans les seules commissions vues", async () => {
    const { chef, equipier } = await scene();
    await seConnecter(chef);
    const lue = valeur(await listerActivitesVisibles({ participantId: equipier.id }));
    expect(titres(lue.activites)).toEqual(["A pilotée", "B suivie"]);
    const combinee = valeur(
      await listerActivitesVisibles({ participantId: equipier.id, texte: "suivie" }),
    );
    expect(titres(combinee.activites)).toEqual(["B suivie"]);
    await seConnecter(await sansCommission());
    expect(valeur(await listerActivitesVisibles({ participantId: equipier.id })).total).toBe(0);
  });

  it("dit que le plafond est atteint", async () => {
    const { chef } = await scene();
    const profil = await profilDe(chef);
    const coupee = await activitesVisibles(profil, { enRetard: false }, 2);
    expect(coupee).toMatchObject({ total: 3, plafondAtteint: true });
    expect(coupee.activites).toHaveLength(2);
    await expect(activitesVisibles(profil, { enRetard: false }, 3)).resolves.toMatchObject({
      plafondAtteint: false,
    });
  });
});
