// Données d'essai de l'espace du comité, créées par les actions du moteur.
//   npx tsx tests/admin/peupler.ts [--vider]
// Tout est fictif : les adresses finissent par `example.test`, seul repère de
// `--vider`, qui laisse les comptes du comité et le journal d'audit intacts.
import "dotenv/config";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";

import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { envoyerDemandePartenariat, envoyerMessageContact } from "@/server/actions/messages";
import {
  confirmerPaiementSimule,
  declarerPaiement,
  demarrerPaiement,
  refuserPaiementSimule,
} from "@/server/actions/paiement";
import { definirMailer } from "@/server/courriels/mailer";
import { db } from "@/server/db";
import type { Resultat } from "@/server/types";
import {
  CODES_FORMULE,
  FORMATS_INTERET,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  MODES_TRANSPORT,
  TAILLES_TSHIRT,
} from "@/server/validation/constantes";

const DOMAINE = "example.test";

const PRENOMS = [
  "Éloïse", "Zoé", "Gaël", "Noémie", "Jérôme", "Maëlys",
  "Cécile", "Anaïs", "Stéphane", "Inès", "Raphaël", "Aïcha",
];
const NOMS = [
  "N'Guessan-Essai", "Participant Fictif", "Essai-Démo", "Fictif-Bérété",
  "Testeur-Kouamé", "Spécimen", "Essai", "Exemple-Ahoué",
];
const CLUBS = [
  "Club Fictif Étoilé", "Club Fictif des Lagunes", "Club Fictif Baobab",
  "Club Fictif de la Forêt Sacrée", "Club Fictif Horizon", "Club Fictif Éléphant Doré",
  "Club Fictif Sassandra", "Club Fictif Cacaoyer",
];
const VILLES = ["Ville Essai", "Cité Fictive", "Bourg-Démo", "Port-Exemple"];
const MOYENS = ["ORANGE_MONEY", "MTN", "MOOV", "WAVE", "CARTE", "VIREMENT"] as const;

const nomLong = "Participant-Fictif-Au-Nom-Extrêmement-Long-Pour-Essayer-Le-Tableau".padEnd(80, "x");
const prenomsLongs = "Éloïse Marie-Françoise Bénédicte Gwenaëlle Anne-Sophie Joséphine Clémentine".repeat(2).slice(0, 118);
const emailLong = `adresse.fictive.volontairement.interminable.pour.essai@sous-domaine-tres-long-de-demonstration.${DOMAINE}`;

const de = <T>(liste: readonly T[], i: number): T => liste[i % liste.length];
const deux = (n: number) => String(n % 100).padStart(2, "0");
// Un numéro étranger de temps en temps : tous les pays sont admis.
const telephone = (i: number) =>
  i % 9 === 4 ? `+33 6 00 00 00 ${deux(i)}` : `07 00 00 00 ${deux(i)}`;

function exiger<T extends object>(resultat: Resultat<T>, quoi: string) {
  if (!resultat.ok) throw new Error(`${quoi} : ${JSON.stringify(resultat.erreurs)}`);
  return resultat;
}

interface Inscrit {
  reference: string;
  email: string;
}

function participant(n: number, position: number) {
  // Les formules tournent ; ROTARACT impose la qualité Rotaractien.
  const formule = de(CODES_FORMULE, position);
  return {
    nom: de(NOMS, n),
    prenoms: de(PRENOMS, n),
    email: `participant.${n}@${DOMAINE}`,
    telephone: telephone(n),
    qualite:
      formule === "ROTARACT"
        ? "ROTARACTIEN"
        : de(["ROTARIEN", "CONJOINT", "INVITE", "ROTARIEN"] as const, position),
    club: de(CLUBS, n),
    fonctionClub: n % 5 === 0 ? "Fonction d'essai" : "",
    formule,
    tailleTshirt: de(TAILLES_TSHIRT, n),
    restrictionsAlimentaires:
      n % 7 === 0 ? "Allergie fictive aux arachides" : n % 11 === 0 ? "Végétarien (essai)" : "",
    jourArrivee: de(JOURS_ARRIVEE, n),
    modeTransport: de(MODES_TRANSPORT, n),
    hebergement: de(HEBERGEMENTS, n),
    besoinNavette: n % 3 === 0,
    sortieAgroforesterie: n % 4 === 0,
    apresMidiBogats: n % 5 === 0,
  };
}

async function semerDossiers(nombre: number): Promise<Inscrit[]> {
  const dossiers: Inscrit[] = [];
  let n = 0;
  for (let i = 0; i < nombre; i++) {
    // Un dossier sur quatre est un groupe de 2 à 5 personnes.
    const taille = i % 4 === 3 ? 2 + (Math.floor(i / 4) % 4) : 1;
    const participants = Array.from({ length: taille }, (_, p) => participant(n++, i + p));
    const email = i === 1 ? emailLong : `payeur.${i + 1}@${DOMAINE}`;
    const payeur = {
      nom: participants[0].nom,
      prenoms: participants[0].prenoms,
      email,
      telephone: participants[0].telephone,
    };
    if (i === 0 || i === 1) {
      payeur.nom = participants[0].nom = nomLong;
      payeur.prenoms = participants[0].prenoms = prenomsLongs;
    }
    const { reference } = exiger(
      await creerDossier({ type: taille > 1 ? "GROUPE" : "INDIVIDUELLE", payeur, participants }),
      `dossier ${i + 1}`,
    );
    dossiers.push({ reference, email });
  }
  return dossiers;
}

async function semerClubs(): Promise<Inscrit[]> {
  const clubs: Inscrit[] = [];
  for (const [i, nomClub] of CLUBS.entries()) {
    const email = `club.${i + 1}@${DOMAINE}`;
    const { reference } = exiger(
      await creerInscriptionClub({
        nomClub,
        ville: de(VILLES, i),
        contact: {
          nom: de(NOMS, i + 3),
          prenoms: de(PRENOMS, i + 5),
          fonction: "Contact fictif",
          email,
          telephone: telephone(i + 60),
        },
        nombreDelegues: i % 3 === 0 ? "" : String(3 + i * 2),
      }),
      nomClub,
    );
    clubs.push({ reference, email });
  }
  return clubs;
}

async function declarer(inscrit: Inscrit, i: number) {
  exiger(
    await declarerPaiement({
      ...inscrit,
      moyen: de(MOYENS, i),
      referenceTransaction: `ESSAI-${inscrit.reference.slice(4)}`,
    }),
    `déclaration ${inscrit.reference}`,
  );
}

/** Ouvre un paiement simulé et renvoie son identifiant. */
async function ouvrirSimulation(inscrit: Inscrit): Promise<string> {
  const demarrage = exiger(await demarrerPaiement(inscrit), `paiement ${inscrit.reference}`);
  assert(demarrage.etape === "redirection", `étape inattendue : ${demarrage.etape}`);
  const ref = new URL(demarrage.url, "http://localhost").searchParams.get("ref");
  assert(ref, "identifiant de simulation absent");
  return ref;
}

async function payer(inscrit: Inscrit) {
  const resultat = exiger(
    await confirmerPaiementSimule(await ouvrirSimulation(inscrit)),
    `confirmation ${inscrit.reference}`,
  );
  assert.equal(resultat.statut, "CONFIRME");
}

async function semerMessages() {
  const sujets = [
    "Question d'essai sur l'hébergement",
    "Demande fictive de reçu",
    "Accès au site de l'événement (essai)",
    "Message d'essai très long",
  ];
  for (const [i, sujet] of sujets.entries()) {
    exiger(
      await envoyerMessageContact({
        nom: de(NOMS, i),
        prenoms: de(PRENOMS, i),
        email: `message.${i + 1}@${DOMAINE}`,
        telephone: i % 2 === 0 ? telephone(i + 80) : "",
        sujet,
        message:
          i === 3
            ? "Ceci est un long message d'essai, entièrement fictif, avec des accents. ".repeat(40)
            : "Bonjour, ceci est un message d'essai entièrement fictif. Merci.",
      }),
      sujet,
    );
  }
  for (const [i, formatInteret] of FORMATS_INTERET.slice(0, 3).entries()) {
    exiger(
      await envoyerDemandePartenariat({
        organisation: `Société Fictive d'Essai n° ${i + 1}`,
        nomContact: `${de(PRENOMS, i + 2)} ${de(NOMS, i + 1)}`,
        fonction: i === 0 ? "" : "Responsable fictif",
        email: `partenaire.${i + 1}@${DOMAINE}`,
        telephone: telephone(i + 90),
        formatInteret,
        message:
          i === 2
            ? "Proposition de partenariat fictive et détaillée, pour éprouver la mise en page. ".repeat(35)
            : "Demande de partenariat d'essai, entièrement fictive.",
      }),
      `partenariat ${i + 1}`,
    );
  }
}

async function vider() {
  const essai = { endsWith: DOMAINE };
  const paiements = await db.paiement.deleteMany({
    where: {
      OR: [{ dossier: { payeurEmail: essai } }, { inscriptionClub: { contactEmail: essai } }],
    },
  });
  // Les participants suivent leur dossier (suppression en cascade).
  const dossiers = await db.dossierInscription.deleteMany({ where: { payeurEmail: essai } });
  const clubs = await db.inscriptionClub.deleteMany({ where: { contactEmail: essai } });
  const messages = await db.contactMessage.deleteMany({ where: { email: essai } });
  const partenariats = await db.partnerRequest.deleteMany({ where: { email: essai } });
  console.log(
    `Effacé : ${dossiers.count} dossiers, ${clubs.count} clubs, ${paiements.count} paiements, ` +
      `${messages.count} messages, ${partenariats.count} partenariats.`,
  );
}

async function compter() {
  const essai = { endsWith: DOMAINE };
  const dossier = { payeurEmail: essai };
  const club = { contactEmail: essai };
  const statuts = (lignes: { statut: string }[]) => {
    const total: Record<string, number> = {};
    for (const { statut } of lignes) total[statut] = (total[statut] ?? 0) + 1;
    return total;
  };
  const select = { statut: true } as const;
  return {
    dossiers: await db.dossierInscription.count({ where: dossier }),
    groupes: await db.dossierInscription.count({ where: { ...dossier, type: "GROUPE" } }),
    participants: await db.participant.count({ where: { dossier } }),
    clubs: await db.inscriptionClub.count({ where: club }),
    statutsDossiers: statuts(await db.dossierInscription.findMany({ where: dossier, select })),
    statutsClubs: statuts(await db.inscriptionClub.findMany({ where: club, select })),
    paiements: statuts(
      await db.paiement.findMany({
        where: { OR: [{ dossier }, { inscriptionClub: club }] },
        select,
      }),
    ),
    messages: await db.contactMessage.count({ where: { email: essai } }),
    partenariats: await db.partnerRequest.count({ where: { email: essai } }),
  };
}

async function principal() {
  const { values } = parseArgs({ options: { vider: { type: "boolean", default: false } } });
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusé : NODE_ENV vaut « production ».");
  }
  // Sans elle, le client ouvrirait `./dev.db` : les essais iraient dans la mauvaise base.
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL n'est pas renseignée.");
  // Pour ce seul processus : la simulation n'existe qu'en développement et en test.
  Object.assign(process.env, {
    NODE_ENV: process.env.NODE_ENV || "development",
    PAYMENT_PROVIDER: "simulation",
  });
  // Aucun courriel d'essai à l'écran.
  definirMailer({ envoyer: async () => {} });

  if (values.vider) await vider();

  const dossiers = await semerDossiers(30);
  const clubs = await semerClubs();

  // Dossiers 3 à 8 et clubs 1 à 3 : paiements déclarés, à vérifier.
  for (let i = 2; i < 8; i++) await declarer(dossiers[i], i);
  for (let i = 0; i < 3; i++) await declarer(clubs[i], i + 3);
  // Dossiers 9 à 14 et clubs 4 et 5 : payés par la simulation.
  for (const inscrit of [...dossiers.slice(8, 14), clubs[3], clubs[4]]) await payer(inscrit);
  // Un paiement resté ouvert, puis un paiement refusé.
  await ouvrirSimulation(dossiers[14]);
  exiger(await refuserPaiementSimule(await ouvrirSimulation(dossiers[15])), "refus simulé");

  await semerMessages();

  const compteurs = await compter();
  console.log(JSON.stringify(compteurs, null, 2));
  // Après `--vider`, la base ne contient que ce semis en fait de données d'essai.
  if (values.vider) {
    assert.equal(compteurs.dossiers, 30);
    assert.equal(compteurs.clubs, 8);
    assert.deepEqual(compteurs.paiements, { A_VERIFIER: 9, CONFIRME: 8, ECHOUE: 1, INITIE: 1 });
  }
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
