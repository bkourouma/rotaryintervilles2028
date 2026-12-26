// Données fictives pour essayer les écrans des sponsors et du budget : comptes habilités,
// inscriptions payées, une demande du formulaire « Devenir partenaire », deux lignes de
// budget et deux dépenses. Aucune entreprise sponsor n'est créée : elles le seront à l'écran.
//   npx tsx tests/admin/sponsors/peupler.ts <fichier-des-mots-de-passe> [--vider]
// Le fichier des mots de passe doit être hors du dépôt. Seul repère de `--vider` : les
// adresses `spo-…@example.test` et les lignes qu'elles ont créées. Les comptes restent (le
// journal d'audit les désigne), leur mot de passe est remplacé. Sans `--vider`, un semis déjà
// présent est laissé tel quel : relancer le script ne double rien.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { envoyerDemandePartenariat } from "@/server/actions/messages";
import { confirmerPaiementSimule, demarrerPaiement } from "@/server/actions/paiement";
import { creerCompte, reinitialiserMotDePasse } from "@/server/comptes";
import { definirMailer } from "@/server/courriels/mailer";
import { db } from "@/server/db";
import type { Resultat } from "@/server/types";
import {
  CODES_FORMULE,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  MODES_TRANSPORT,
  TAILLES_TSHIRT,
} from "@/server/validation/constantes";

const MARQUE = "spo-";
const DOMAINE = "@example.test";
const mien = { startsWith: MARQUE, endsWith: DOMAINE };
const courriel = (local: string) => `${MARQUE}${local}${DOMAINE}`;

const COMPTES = [
  { cle: "admin1", nom: "Administrateur Sponsors Un", role: "ADMINISTRATEUR", sponsoring: false, tresorerie: false },
  { cle: "admin2", nom: "Administrateur Sponsors Deux", role: "ADMINISTRATEUR", sponsoring: false, tresorerie: false },
  { cle: "habil1", nom: "Habilité Sponsors Un", role: "MEMBRE", sponsoring: true, tresorerie: false },
  { cle: "habil2", nom: "Habilité Sponsors Deux", role: "MEMBRE", sponsoring: true, tresorerie: false },
  { cle: "tresor", nom: "Trésorerie Sponsors", role: "MEMBRE", sponsoring: false, tresorerie: true },
  { cle: "membre", nom: "Membre Sponsors", role: "MEMBRE", sponsoring: false, tresorerie: false },
] as const;

const LIGNES = [
  { commission: "transport", libelle: "Essai sponsors — navettes fictives", montantPrevuFcfa: 5000 },
  { commission: "protocole", libelle: "Essai sponsors — badges fictifs", montantPrevuFcfa: 2000 },
] as const;

// Deux dépenses : une seule approuvée (à payer), une payée.
const DEPENSES = [
  {
    ligne: LIGNES[0].libelle,
    libelle: "Essai sponsors — location fictive de navette",
    montantFcfa: 3000,
    date: "2026-12-10",
    beneficiaire: "Prestataire fictif",
    saisie: "tresor",
    approbateur: "admin1",
    payee: false,
  },
  {
    ligne: LIGNES[1].libelle,
    libelle: "Essai sponsors — impression fictive de badges",
    montantFcfa: 800,
    date: "2026-12-12",
    beneficiaire: "Imprimerie fictive",
    saisie: "tresor",
    approbateur: "admin2",
    payee: true,
  },
] as const;

const ORGANISATION_DEMANDE = "Société Fictive Demande n° 1";

const de = <T>(liste: readonly T[], i: number): T => liste[i % liste.length];
const deux = (n: number) => String(n % 100).padStart(2, "0");

function exiger<T extends object>(resultat: Resultat<T>, quoi: string) {
  if (!resultat.ok) throw new Error(`${quoi} : ${JSON.stringify(resultat.erreurs)}`);
  return resultat;
}

function participant(n: number, formule: (typeof CODES_FORMULE)[number]) {
  return {
    nom: `Spécimen ${n}`,
    prenoms: "Essai Sponsors",
    email: courriel(`participant-${n}`),
    telephone: `07 00 00 01 ${deux(n)}`,
    qualite: formule === "ROTARACT" ? "ROTARACTIEN" : "ROTARIEN",
    club: "Club Fictif Sponsors",
    fonctionClub: "",
    formule,
    tailleTshirt: de(TAILLES_TSHIRT, n),
    restrictionsAlimentaires: "",
    jourArrivee: de(JOURS_ARRIVEE, n),
    modeTransport: de(MODES_TRANSPORT, n),
    hebergement: de(HEBERGEMENTS, n),
    besoinNavette: false,
    sortieAgroforesterie: false,
    apresMidiBogats: false,
  };
}

/** Ouvre le paiement simulé du dossier ou du club, puis le confirme. */
async function payer(reference: string, email: string) {
  const demarrage = exiger(await demarrerPaiement({ reference, email }), `paiement ${reference}`);
  assert(demarrage.etape === "redirection", `étape inattendue : ${demarrage.etape}`);
  const ref = new URL(demarrage.url, "http://localhost").searchParams.get("ref");
  assert(ref, "identifiant de simulation absent");
  const confirme = exiger(await confirmerPaiementSimule(ref), `confirmation ${reference}`);
  assert.equal(confirme.statut, "CONFIRME");
}

/** Un dossier individuel par formule, un dossier payé puis annulé, et une cotisation de club payée. */
async function semerInscriptions() {
  const existants = await db.dossierInscription.count({ where: { payeurEmail: mien } });
  if (existants > 0) {
    console.log("Inscriptions déjà présentes : ignorées (`--vider` repart de zéro).");
    return;
  }
  const dossier = async (n: number, formule: (typeof CODES_FORMULE)[number]) => {
    const participants = [participant(n, formule)];
    const payeur = {
      nom: participants[0].nom,
      prenoms: participants[0].prenoms,
      email: courriel(`payeur-${n}`),
      telephone: participants[0].telephone,
    };
    const { reference } = exiger(
      await creerDossier({ type: "INDIVIDUELLE", payeur, participants }),
      `dossier ${formule}`,
    );
    return { reference, email: payeur.email };
  };

  // Un dossier payé par formule individuelle.
  for (const [i, formule] of CODES_FORMULE.entries()) {
    const { reference, email } = await dossier(i + 1, formule);
    await payer(reference, email);
  }

  // Un dossier payé, puis annulé : paiement CONFIRME conservé sur un dossier ANNULE.
  const annule = await dossier(CODES_FORMULE.length + 1, "SIMPLE");
  await payer(annule.reference, annule.email);
  await db.dossierInscription.update({
    where: { reference: annule.reference },
    data: { statut: "ANNULE", annuleLe: new Date() },
  });

  // Une cotisation de club payée.
  const club = exiger(
    await creerInscriptionClub({
      nomClub: "Club Fictif Sponsors",
      ville: "Ville Essai",
      contact: {
        nom: "Contact Fictif",
        prenoms: "Essai Sponsors",
        fonction: "Contact fictif",
        email: courriel("club"),
        telephone: "07 00 00 01 90",
      },
      nombreDelegues: "4",
    }),
    "club",
  );
  await payer(club.reference, courriel("club"));
}

async function semerDemande() {
  const existante = await db.partnerRequest.findFirst({
    where: { organisation: ORGANISATION_DEMANDE, email: courriel("demande") },
    select: { id: true },
  });
  if (existante) return;
  exiger(
    await envoyerDemandePartenariat({
      organisation: ORGANISATION_DEMANDE,
      nomContact: "Contact Fictif",
      fonction: "Responsable fictif",
      email: courriel("demande"),
      telephone: "07 00 00 01 97",
      formatInteret: "PARTENARIAT_EVENEMENT",
      message: "Demande de partenariat fictive, pour essayer l'écran des sponsors.",
    }),
    "demande de partenariat",
  );
}

/** Lignes et dépenses ; les lignes se mettent à jour, les dépenses ne se doublent pas. */
async function semerBudget(ids: Record<string, string>) {
  const ligneIds: Record<string, string> = {};
  for (const ligne of LIGNES) {
    const { id } = await db.ligneBudget.upsert({
      where: { commission_libelle: { commission: ligne.commission, libelle: ligne.libelle } },
      create: { ...ligne, auteurId: ids.admin1 },
      update: { montantPrevuFcfa: ligne.montantPrevuFcfa },
      select: { id: true },
    });
    ligneIds[ligne.libelle] = id;
  }

  const existantes = await db.depense.count({ where: { ligne: { auteur: { email: mien } } } });
  if (existantes > 0) {
    console.log("Dépenses déjà présentes : ignorées (`--vider` repart de zéro).");
    return;
  }
  const maintenant = new Date();
  for (const depense of DEPENSES) {
    await db.depense.create({
      data: {
        ligneId: ligneIds[depense.ligne],
        libelle: depense.libelle,
        montantFcfa: depense.montantFcfa,
        date: depense.date,
        beneficiaire: depense.beneficiaire,
        statut: depense.payee ? "PAYEE" : "ENGAGEE",
        saisieParId: ids[depense.saisie],
        valideeLe: maintenant,
        valideeParId: ids[depense.approbateur],
        approbations: { create: { approbateurId: ids[depense.approbateur] } },
        payeeLe: depense.payee ? maintenant : null,
        payeeParId: depense.payee ? ids.tresor : null,
      },
    });
  }
}

async function vider() {
  // Les paiements d'abord : ils bloquent la suppression de leur dossier ou de leur club.
  const paiements = await db.paiement.deleteMany({
    where: {
      OR: [{ dossier: { payeurEmail: mien } }, { inscriptionClub: { contactEmail: mien } }],
    },
  });
  const dossiers = await db.dossierInscription.deleteMany({ where: { payeurEmail: mien } });
  const clubs = await db.inscriptionClub.deleteMany({ where: { contactEmail: mien } });
  // Une demande convertie en entreprise se garde : elle lie l'entreprise à la demande.
  const partenariats = await db.partnerRequest.deleteMany({
    where: { email: mien, conversion: { is: null } },
  });

  const depense = { ligne: { auteur: { email: mien } } };
  await db.notification.deleteMany({ where: { depense } });
  await db.approbationDepense.deleteMany({ where: { depense } });
  await db.pieceJointe.deleteMany({ where: { depense } });
  const depenses = await db.depense.deleteMany({ where: depense });
  const lignes = await db.ligneBudget.deleteMany({ where: { auteur: { email: mien } } });

  console.log(
    `Effacé : ${dossiers.count} dossiers, ${clubs.count} clubs, ${paiements.count} paiements, ` +
      `${partenariats.count} demandes, ${depenses.count} dépenses, ${lignes.count} lignes.`,
  );
}

async function compter() {
  const dossier = { payeurEmail: mien };
  const club = { contactEmail: mien };
  const statuts = (lignes: { statut: string }[]) => {
    const total: Record<string, number> = {};
    for (const { statut } of lignes) total[statut] = (total[statut] ?? 0) + 1;
    return total;
  };
  const select = { statut: true } as const;
  const paiements = await db.paiement.findMany({
    where: { OR: [{ dossier }, { inscriptionClub: club }] },
    select: {
      statut: true,
      montantFcfa: true,
      montantRecuFcfa: true,
      dossier: { select: { reference: true } },
      inscriptionClub: { select: { reference: true } },
    },
  });
  return {
    comptes: await db.compteComite.count({ where: { email: mien } }),
    dossiers: await db.dossierInscription.count({ where: dossier }),
    participants: await db.participant.count({ where: { dossier } }),
    clubs: await db.inscriptionClub.count({ where: club }),
    statutsDossiers: statuts(await db.dossierInscription.findMany({ where: dossier, select })),
    statutsClubs: statuts(await db.inscriptionClub.findMany({ where: club, select })),
    paiements: statuts(paiements),
    detailPaiements: paiements.map((p) => ({
      cible: (p.dossier ?? p.inscriptionClub)?.reference,
      statut: p.statut,
      montantFcfa: p.montantFcfa,
      montantRecuFcfa: p.montantRecuFcfa,
    })),
    demandes: await db.partnerRequest.count({ where: { email: mien } }),
    lignes: await db.ligneBudget.count({ where: { auteur: { email: mien } } }),
    depenses: statuts(
      await db.depense.findMany({ where: { ligne: { auteur: { email: mien } } }, select }),
    ),
  };
}

async function principal() {
  const { values, positionals } = parseArgs({
    options: { vider: { type: "boolean", default: false } },
    allowPositionals: true,
  });
  if (process.env.NODE_ENV === "production") throw new Error("Refusé en production.");
  // Sans elle, le client ouvrirait `./dev.db` : les essais iraient dans la mauvaise base.
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL n’est pas renseignée.");
  const [sortie] = positionals;
  if (!sortie) throw new Error("Donnez le fichier où écrire les mots de passe (hors du dépôt).");

  // Pour ce seul processus : la simulation n'existe qu'en développement et en test.
  Object.assign(process.env, {
    NODE_ENV: process.env.NODE_ENV || "development",
    PAYMENT_PROVIDER: "simulation",
  });
  // Aucun courriel d'essai à l'écran.
  definirMailer({ envoyer: async () => {} });

  if (values.vider) await vider();

  const secrets: Record<string, { email: string; motDePasse: string }> = {};
  const ids: Record<string, string> = {};
  for (const compte of COMPTES) {
    const email = courriel(compte.cle);
    const motDePasse = randomBytes(18).toString("base64url");
    const existant = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
    if (existant) await reinitialiserMotDePasse(existant.id, motDePasse, "essai");
    const id =
      existant?.id ??
      (await creerCompte({ email, nom: compte.nom, role: compte.role, motDePasse }, "essai")).id;
    await db.compteComite.update({
      where: { id },
      data: {
        actif: true,
        role: compte.role,
        sponsoring: compte.sponsoring,
        tresorerie: compte.tresorerie,
      },
    });
    ids[compte.cle] = id;
    secrets[compte.cle] = { email, motDePasse };
  }
  writeFileSync(sortie, JSON.stringify(secrets, null, 2), { mode: 0o600 });

  await semerInscriptions();
  await semerDemande();
  await semerBudget(ids);

  const compteurs = await compter();
  console.log(JSON.stringify(compteurs, null, 2));
  // Le semis complet, à chaque exécution : un écart signale un semis partiel, à refaire avec `--vider`.
  assert.equal(compteurs.comptes, COMPTES.length);
  assert.equal(compteurs.dossiers, CODES_FORMULE.length + 1);
  assert.equal(compteurs.clubs, 1);
  assert.equal(compteurs.demandes, 1);
  assert.equal(compteurs.lignes, LIGNES.length);
  assert.deepEqual(compteurs.depenses, { ENGAGEE: 1, PAYEE: 1 });
  assert.deepEqual(compteurs.paiements, { CONFIRME: CODES_FORMULE.length + 2 });
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
