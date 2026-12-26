/**
 * Jeu fictif complet du budget. Importer `./helpers` AVANT ce fichier.
 *
 * Recettes encaissées, telles que les rapports doivent les compter :
 *
 * | Date       | Opération                                        | Compté  |
 * |------------|--------------------------------------------------|---------|
 * | 2027-03-10 | dossier 1 : pack complet 70 000 + simple 25 000  |  95 000 |
 * | 2027-03-20 | dossier 4, ANNULÉ                                |  (à part 70 000) |
 * | 2027-04-05 | dossier 2 : 70 000 + 40 000 + 25 000, reçu 150 000 | 150 000 dont 15 000 de trop-perçu |
 * | 2027-04-15 | cotisation du club 1                             | 200 000 |
 * | 2027-04-16 | cotisation du club 2, ANNULÉ                     |  (à part 200 000) |
 * | 2027-04-20 | sponsor B, versement validé                      |  60 000 |
 * | 2027-05-02 | sponsor A, versement validé                      | 300 000 |
 * | 2027-05-15 | don validé                                       |  30 000 |
 * | 2027-06-01 | subvention validée                               |  40 000 |
 * | 2027-06-10 | sponsor A, versement validé                      | 100 000 |
 * | 2027-07-05 | remboursement validé de la dépense R             |  12 000 |
 *
 * Non comptés : dossier 3 (paiement à vérifier), club 3 (paiement initié), versement non
 * validé (50 000), versement annulé (80 000), vente non validée (10 000), don annulé
 * (5 000). Apport en nature du sponsor C : 250 000, hors trésorerie.
 *
 * Total : inscriptions 245 000 + cotisations 200 000 + sponsoring 460 000 + autres 82 000
 * = 987 000.
 *
 * Dépenses : ligne « Cars fictifs » (transport, prévu 500 000) et « Repas fictif »
 * (gala-restauration, prévu 100 000).
 *
 * | Dépense | Montant | État                                               |
 * |---------|---------|----------------------------------------------------|
 * | A       | 100 000 | engagée, validée                                   |
 * | B       | 200 000 | payée le 2027-04-02                                |
 * | C       |  50 000 | payée le 2027-04-10 puis annulée, rien remboursé   |
 * | R       |  12 000 | payée le 2027-05-03 puis annulée, remboursée       |
 * | E       |  30 000 | annulée sans avoir été payée                       |
 * | F       | 150 000 | engagée, seconde approbation attendue (repas)      |
 *
 * Engagé (non annulées) = A + B + F = 450 000. Payé = B + R = 212 000. Reste à payer =
 * A + F = 250 000. En attente = F = 150 000. Annulé = C + R + E = 92 000.
 */
import { db } from "@/server/db";

import {
  administrateur,
  depense,
  engagement,
  entreprise,
  habiliteSponsoring,
  ligneBudget,
  previsionRecette,
  recetteManuelle,
  recetteValidee,
  sansCommission,
  tresorier,
  versement,
  versementRecu,
  versementValide,
} from "./helpers";

const midi = (jour: string) => new Date(`${jour}T12:00:00Z`);

let numero = 0;

type Formule = "PACK_GALA" | "PACK_DEJEUNERS" | "SIMPLE" | "ROTARACT";
const TARIFS: Record<Formule, number> = {
  PACK_GALA: 70_000,
  PACK_DEJEUNERS: 40_000,
  SIMPLE: 25_000,
  ROTARACT: 25_000,
};

export async function paiementDossier(
  formules: Formule[],
  paiement: { jour: string; statut?: "CONFIRME" | "A_VERIFIER"; recu?: number },
  annule = false,
) {
  numero += 1;
  const total = formules.reduce((s, f) => s + TARIFS[f], 0);
  const { statut = "CONFIRME", jour, recu } = paiement;
  return db.dossierInscription.create({
    data: {
      reference: `FICTIF-${numero}`,
      type: formules.length > 1 ? "GROUPE" : "INDIVIDUELLE",
      payeurNom: "Essai",
      payeurPrenoms: "Payeur Fictif",
      payeurEmail: "payeur@example.test",
      payeurTelephone: "+2250700000002",
      montantTotalFcfa: total,
      statut: annule ? "ANNULE" : "PAYE",
      participants: {
        create: formules.map((formule) => ({
          nom: "Essai",
          prenoms: "Participant Fictif",
          email: "participant@example.test",
          telephone: "+2250700000001",
          qualite: "ROTARIEN",
          club: "Club Fictif",
          formule,
          tarifFcfa: TARIFS[formule],
          tailleTshirt: "L",
          jourArrivee: "VENDREDI",
          modeTransport: "CAR_DE_CLUB",
          hebergement: "NON_DECIDE",
        })),
      },
      paiements: {
        create: {
          prestataire: "SIMULATION",
          transactionId: `tx-${numero}`,
          montantFcfa: total,
          montantRecuFcfa: recu,
          statut,
          confirmeLe: statut === "CONFIRME" ? midi(jour) : null,
        },
      },
    },
  });
}

export async function paiementClub(
  jour: string,
  options: { statut?: "CONFIRME" | "INITIE"; annule?: boolean } = {},
) {
  numero += 1;
  const { statut = "CONFIRME", annule = false } = options;
  return db.inscriptionClub.create({
    data: {
      reference: `CLUB-${numero}`,
      nomClub: "Club Fictif",
      ville: "Ville Fictive",
      contactNom: "Essai",
      contactPrenoms: "Contact Fictif",
      contactFonction: "Secrétaire",
      contactEmail: "contact@example.test",
      contactTelephone: "+2250700000003",
      montantFcfa: 200_000,
      statut: annule ? "ANNULE" : "PAYE",
      paiements: {
        create: {
          prestataire: "SIMULATION",
          transactionId: `tx-${numero}`,
          montantFcfa: 200_000,
          statut,
          confirmeLe: statut === "CONFIRME" ? midi(jour) : null,
        },
      },
    },
  });
}

export async function jeuComplet() {
  const admin = await administrateur();
  const caisse = await tresorier();
  const habilite = await habiliteSponsoring();
  const simple = await sansCommission();
  const auteur = { creeParId: admin.id };

  await paiementDossier(["PACK_GALA", "SIMPLE"], { jour: "2027-03-10" });
  await paiementDossier(["PACK_GALA", "PACK_DEJEUNERS", "ROTARACT"], {
    jour: "2027-04-05",
    recu: 150_000,
  });
  await paiementDossier(["SIMPLE"], { jour: "2027-04-06", statut: "A_VERIFIER" });
  await paiementDossier(["PACK_GALA"], { jour: "2027-03-20" }, true);
  await paiementClub("2027-04-15");
  await paiementClub("2027-04-16", { annule: true });
  await paiementClub("2027-04-17", { statut: "INITIE" });

  const sponsor = (raisonSociale: string, surcharges = {}) =>
    entreprise({
      ...auteur,
      raisonSociale,
      etape: "CONFIRME",
      etapeLe: midi("2027-04-01"),
      ...surcharges,
    });
  const a = await sponsor("Société Fictive Alpha");
  const b = await sponsor("Société Fictive Bêta");
  const c = await sponsor("Société Fictive Gamma");
  await engagement({ entrepriseId: c.id, nature: "EN_NATURE", valeurEstimeeFcfa: 250_000 });
  const valide = { recuSaisiParId: habilite.id, valideParId: admin.id };
  const recu = (entrepriseId: string, montant: number, dateReception: string, plus = {}) =>
    versementValide({
      ...valide,
      entrepriseId,
      montantAttenduFcfa: montant,
      dateReception,
      ...plus,
    });
  await recu(a.id, 300_000, "2027-05-02");
  await recu(a.id, 100_000, "2027-06-10");
  await recu(b.id, 60_000, "2027-04-20");
  await recu(b.id, 80_000, "2027-04-21", { annuleLe: midi("2027-04-22"), annuleParId: admin.id });
  await versementRecu({
    entrepriseId: a.id,
    montantAttenduFcfa: 50_000,
    recuSaisiParId: habilite.id,
    dateReception: "2027-05-20",
  });
  await versement({ entrepriseId: a.id, montantAttenduFcfa: 999_999 });

  const cars = await ligneBudget({
    auteurId: admin.id,
    libelle: "Cars fictifs",
    montantPrevuFcfa: 500_000,
  });
  const repas = await ligneBudget({
    auteurId: admin.id,
    libelle: "Repas fictif",
    commission: "gala-restauration",
    montantPrevuFcfa: 100_000,
  });
  const validee = { valideeParId: admin.id, valideeLe: midi("2027-03-30") };
  const payee = (jour: string) => ({ statut: "PAYEE" as const, payeeLe: midi(jour), ...validee });
  const annulee = {
    annuleeLe: midi("2027-05-10"),
    annuleeParId: admin.id,
    motifAnnulation: "Motif fictif",
  };
  const saisir = (libelle: string, montantFcfa: number, date: string, plus = {}) =>
    depense({ ligneId: cars.id, saisieParId: caisse.id, libelle, montantFcfa, date, ...plus });
  await saisir("Dépense A", 100_000, "2027-03-05", validee);
  await saisir("Dépense B", 200_000, "2027-03-08", payee("2027-04-02"));
  const perdue = await saisir("Dépense C", 50_000, "2027-04-01", {
    ...payee("2027-04-10"),
    ...annulee,
  });
  const remboursee = await saisir("Dépense R", 12_000, "2027-05-01", {
    ...payee("2027-05-03"),
    ...annulee,
  });
  await saisir("Dépense E", 30_000, "2027-03-01", annulee);
  await saisir("Dépense F", 150_000, "2027-06-02", { ligneId: repas.id });

  const manuelle = { saisieParId: caisse.id, valideeParId: admin.id };
  await recetteValidee({ ...manuelle, montantFcfa: 30_000, date: "2027-05-15" });
  await recetteValidee({
    ...manuelle,
    categorieId: "subvention",
    montantFcfa: 40_000,
    date: "2027-06-01",
  });
  await recetteValidee({
    ...manuelle,
    categorieId: "autre",
    montantFcfa: 12_000,
    date: "2027-07-05",
    depenseRembourseeId: remboursee.id,
  });
  await recetteManuelle({
    saisieParId: caisse.id,
    categorieId: "vente",
    montantFcfa: 10_000,
    date: "2027-05-16",
  });
  await recetteValidee({
    ...manuelle,
    montantFcfa: 5_000,
    date: "2027-05-17",
    annuleeLe: midi("2027-05-18"),
    annuleeParId: admin.id,
  });

  // Prévu : 1 620 000 en tout.
  await previsionRecette({ type: "INSCRIPTION", formule: "PACK_GALA", montantPrevuFcfa: 280_000 });
  await previsionRecette({ type: "COTISATION_CLUB", montantPrevuFcfa: 400_000 });
  await previsionRecette({ type: "SPONSORING", montantPrevuFcfa: 920_000 });
  await previsionRecette({ type: "AUTRE", categorieId: "don", montantPrevuFcfa: 20_000 });

  return { admin, caisse, habilite, simple, a, b, c, cars, repas, perdue, remboursee };
}
