// Données d'essai de la gestion de projet, créées par les services du moteur.
//   npx tsx tests/admin/projet/peupler.ts <administrateur> <responsable> <membre> [--vider]
// Les trois adresses sont celles de comptes existants, en `example.test`.
// Tout est fictif. `--vider` n'efface que ce que des comptes `example.test` ont écrit,
// puis les comptes de remplissage ; les comptes du comité et le journal d'audit restent.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

import { creerCompte } from "@/server/comptes";
import { db } from "@/server/db";
import { creerActivite } from "@/server/projet/activites/creation";
import {
  changerStatut,
  modifierActivite,
  modifierAvancement,
} from "@/server/projet/activites/modification";
import { ajouterSousTache, cocherSousTache } from "@/server/projet/activites/sousTaches";
import { ajouterAppartenance } from "@/server/projet/appartenances";
import { ajouterCommentaire } from "@/server/projet/commentaires";
import type { RoleCommission } from "@/server/projet/constantes";
import { aujourdhui } from "@/server/projet/dates";
import { creerJalon } from "@/server/projet/jalons/gestion";
import { chargerProfil, type Profil } from "@/server/projet/profil";
import type { CommissionId } from "@/server/projet/referentiel";
import { convertirAction } from "@/server/projet/reunions/conversion";
import { creerCompteRendu, validerCompteRendu } from "@/server/projet/reunions/gestion";
import { creationActiviteSchema } from "@/server/projet/validation/activites";
import { creationCompteRenduSchema } from "@/server/projet/validation/reunions";

const DOMAINE = "@example.test";
const REMPLISSAGE = "@remplissage.example.test";
const A: CommissionId = "gala-restauration";
const B: CommissionId = "transport";
const C: CommissionId = "protocole";

const NOMS = [
  "Aïcha Testeuse-Fictive",
  "Zoé Essai-Démo",
  "Gaël Spécimen",
  "Marie-Françoise Bénédicte Participante-Au-Nom-Extrêmement-Long-Pour-Essai",
  "Inès Exemple-Ahoué",
  "Raphaël Fictif-Bérété",
];

/** Jour décalé de `n` jours par rapport à aujourd'hui. */
function jour(n: number): string {
  const date = new Date(`${aujourdhui()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

async function profilDe(email: string): Promise<Profil> {
  const compte = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
  if (!compte) throw new Error(`Compte introuvable : ${email}`);
  return (await chargerProfil(compte.id))!;
}

async function vider() {
  // Sans arobase : les comptes de remplissage sont dans un sous-domaine.
  const essai = { email: { endsWith: "example.test" } };
  const activites = await db.activite.findMany({ where: { auteur: essai }, select: { id: true } });
  const comptesRendus = await db.compteRendu.findMany({ where: { auteur: essai }, select: { id: true } });
  const ids = activites.map(({ id }) => id);
  const reunions = comptesRendus.map(({ id }) => id);
  await db.$transaction([
    db.notification.deleteMany({ where: { compte: essai } }),
    db.envoiRappel.deleteMany({ where: { OR: [{ compte: essai }, { activiteId: { in: ids } }] } }),
    db.pieceJointe.deleteMany({
      where: { OR: [{ activiteId: { in: ids } }, { compteRenduId: { in: reunions } }] },
    }),
    db.compteRendu.deleteMany({ where: { id: { in: reunions } } }),
    db.historiqueActivite.deleteMany({ where: { activiteId: { in: ids } } }),
    db.commentaireActivite.deleteMany({ where: { activiteId: { in: ids } } }),
    db.activite.deleteMany({ where: { id: { in: ids } } }),
    db.jalon.deleteMany({ where: { auteur: essai } }),
  ]);
  const remplissage = { email: { endsWith: REMPLISSAGE } };
  await db.appartenanceCommission.deleteMany({ where: { compte: essai } });
  const { count } = await db.compteComite.deleteMany({ where: remplissage });
  console.log(`Effacé : ${ids.length} activités, ${reunions.length} comptes rendus, ${count} comptes de remplissage.`);
}

async function appartenir(admin: Profil, compte: Profil, commission: CommissionId, role: RoleCommission) {
  const deja = await db.appartenanceCommission.findUnique({
    where: { compteId_commission: { compteId: compte.id, commission } },
  });
  if (!deja) await ajouterAppartenance({ compteId: compte.id, commission, role }, admin);
}

async function semer(emails: string[]) {
  let [admin, responsable, membre] = await Promise.all(emails.map(profilDe));

  const remplissage: Profil[] = [];
  for (const [i, nom] of NOMS.entries()) {
    const email = `essai.${i + 1}${REMPLISSAGE}`;
    if (!(await db.compteComite.findUnique({ where: { email } }))) {
      // Mot de passe aléatoire et jamais conservé : personne ne se connecte avec ces comptes.
      await creerCompte(
        { email, nom, role: "MEMBRE", motDePasse: randomBytes(24).toString("base64url") },
        "script:peupler-projet",
      );
    }
    remplissage.push(await profilDe(email));
  }

  await appartenir(admin, responsable, A, "RESPONSABLE");
  await appartenir(admin, membre, B, "MEMBRE");
  for (const [i, compte] of remplissage.entries()) {
    await appartenir(admin, compte, [A, A, B, A, C, B][i], i === 2 ? "RESPONSABLE" : "MEMBRE");
  }
  [admin, responsable, membre] = await Promise.all(emails.map(profilDe));

  const creer = (saisie: Record<string, unknown>, auteur: Profil = admin) =>
    creerActivite(creationActiviteSchema.parse(saisie), auteur);
  const [r1, r2, , rLong] = remplissage;

  const { id: jalonA } = await creerJalon(
    {
      titre: "Essai : menus du gala arrêtés",
      commission: A,
      calendrier: { precision: "JOUR", echeance: jour(45), periode: null },
    },
    responsable,
  );
  await creerJalon(
    {
      titre: "Essai : jalon dépassé",
      commission: B,
      calendrier: { precision: "JOUR", echeance: jour(-10), periode: null },
    },
    admin,
  );

  const titresA = [
    "Réserver la salle du dîner d’essai", "Consulter trois traiteurs fictifs", "Choisir la vaisselle d’essai",
    "Établir le plan de table fictif", "Commander les fleurs d’essai", "Valider la carte des boissons",
    "Prévoir les menus végétariens", "Recruter les bénévoles d’essai", "Vérifier la sonorisation fictive",
    "Imprimer les cartons de table", "Organiser la dégustation d’essai", "Préparer le vestiaire fictif",
    "Fixer l’horaire du service",
  ];
  const idsA: string[] = [];
  for (const [i, titre] of titresA.entries()) {
    // Une en retard, une cette semaine, une ensuite, une sans échéance, et ainsi de suite.
    const echeance = [jour(-6 - i), jour(i % 3), jour(20 + i), undefined][i % 4];
    const { id } = await creer(
      {
        titre,
        commission: A,
        echeance,
        priorite: ["NORMALE", "HAUTE", "BASSE", "CRITIQUE"][i % 4],
        responsableId: i % 2 === 0 ? r1.id : responsable.id,
        participantIds: i % 3 === 0 ? [r2.id, rLong.id] : [],
        jalonId: i < 3 ? jalonA : undefined,
        etiquettes: i < 2 ? ["essai"] : [],
      },
      responsable,
    );
    idsA.push(id);
  }
  const { id: longue } = await creer(
    {
      titre:
        "Titre d’essai très long pour vérifier que rien ne déborde au téléphone, même avec unmotinterminableanticonstitutionnellementsansfin-ni-coupure",
      description: `Description fictive.\n\n${"Une phrase de remplissage pour l’essai. ".repeat(20)}\nhttps://exemple.example.test/${"segment-tres-long-".repeat(8)}`,
      commission: A,
      echeance: jour(1),
      responsableId: rLong.id,
      participantIds: [r1.id, r2.id, responsable.id],
    },
    responsable,
  );

  const autres: [CommissionId, string][] = [
    [B, "Louer deux navettes fictives"], [B, "Tracer le parcours d’essai"], [B, "Recenser les arrivées fictives"],
    [B, "Prévoir le carburant d’essai"], [B, "Informer les chauffeurs fictifs"], [B, "Préparer la signalétique d’essai"],
    [C, "Établir l’ordre protocolaire d’essai"], [C, "Préparer les chevalets fictifs"], [C, "Répéter la cérémonie d’essai"],
    [C, "Lister les invitations fictives"], ["finances", "Ouvrir le suivi des recettes d’essai"],
    ["scientifique", "Choisir les thèmes d’essai"], ["accueil-hebergement", "Recenser les chambres fictives"],
    ["communication-marketing", "Rédiger l’annonce d’essai"],
  ];
  const idsAutres: string[] = [];
  for (const [i, [commission, titre]] of autres.entries()) {
    const { id } = await creer({
      titre,
      commission,
      echeance: [jour(-3), jour(2), jour(30), undefined, jour(400)][i % 5],
      responsableId: commission === B && i % 2 === 0 ? membre.id : undefined,
    });
    idsAutres.push(id);
  }

  const statut = (id: string, valeur: "EN_COURS" | "BLOQUEE" | "TERMINEE" | "ANNULEE", motif?: string) =>
    changerStatut({ id, statut: valeur, motifBlocage: motif }, admin);
  await statut(idsA[0], "EN_COURS");
  await statut(idsA[4], "BLOQUEE", "En attente d’un devis fictif, relancé deux fois sans réponse.");
  await statut(idsA[5], "EN_COURS");
  await statut(idsA[8], "TERMINEE");
  await statut(idsA[9], "ANNULEE");
  await statut(idsAutres[0], "EN_COURS");
  await statut(idsAutres[1], "TERMINEE");
  await statut(idsAutres[6], "BLOQUEE", "Salle fictive indisponible.");
  await modifierAvancement({ id: idsA[0], avancement: 40 }, admin);

  for (const [i, libelle] of ["Appeler le loueur fictif", "Comparer les devis", "Signer le bon d’essai"].entries()) {
    const { id } = await ajouterSousTache({ activiteId: idsA[0], libelle }, responsable);
    if (i === 0) await cocherSousTache({ id, faite: true }, responsable);
  }
  await ajouterSousTache({ activiteId: longue, libelle: `Sous-tâche-d’essai-${"très-longue-".repeat(12)}` }, responsable);
  await ajouterCommentaire({ activiteId: idsA[0], texte: "Commentaire d’essai : le devis arrive lundi.", mentionIds: [] }, responsable);
  await ajouterCommentaire({ activiteId: longue, texte: `Lien fictif https://exemple.example.test/${"x".repeat(180)}`, mentionIds: [] }, admin);
  // Une modification, pour l'historique.
  await modifierActivite({ id: idsA[1], echeance: jour(5), priorite: "HAUTE" }, admin);

  const compteRendu = (saisie: Record<string, unknown>, auteur: Profil) =>
    creerCompteRendu(creationCompteRenduSchema.parse(saisie), auteur);
  const { id: publie } = await compteRendu(
    {
      titre: "Réunion d’essai de la commission Gala",
      date: jour(-7),
      commission: A,
      lieu: "Salle fictive",
      lienVisio: "https://visio.example.test/essai",
      ordreDuJour: "1. Point d’essai\n2. Autre point fictif",
      presentIds: [responsable.id, r1.id, rLong.id],
      invites: ["Invité Fictif"],
      decisions: ["Retenir le menu d’essai."],
      actions: [
        { libelle: "Relancer le traiteur fictif", responsableId: r1.id, echeance: jour(6) },
        { libelle: "Confirmer la salle d’essai" },
      ],
    },
    responsable,
  );
  await validerCompteRendu(publie, responsable);
  const premiere = await db.actionDecidee.findFirstOrThrow({ where: { compteRenduId: publie }, orderBy: { ordre: "asc" } });
  await convertirAction({ actionId: premiere.id }, responsable);
  await compteRendu({ titre: "Réunion d’essai en brouillon", date: jour(-1), commission: A, decisions: ["Décision fictive."] }, responsable);
  const { id: pleniere } = await compteRendu({ titre: "Plénière d’essai", date: jour(-20) }, admin);
  await validerCompteRendu(pleniere, admin);

  // Notifications : des attributions au membre et à l'administrateur.
  for (const i of [3, 5]) await modifierActivite({ id: idsAutres[i], responsableId: membre.id }, admin);
  await modifierActivite({ id: idsA[2], participantIds: [admin.id] }, responsable);

  console.log(
    JSON.stringify({
      activites: await db.activite.count(),
      comptesRendus: await db.compteRendu.count(),
      jalons: await db.jalon.count(),
      notifications: await db.notification.count(),
      comptes: await db.compteComite.count(),
    }),
  );
}

async function principal() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { vider: { type: "boolean", default: false } },
  });
  if (process.env.NODE_ENV === "production") throw new Error("Refusé : NODE_ENV vaut « production ».");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL n'est pas renseignée.");
  if (positionals.length !== 3 || !positionals.every((email) => email.endsWith(DOMAINE))) {
    throw new Error("Attendu : trois adresses en example.test (administrateur, responsable, membre).");
  }
  if (values.vider) await vider();
  await semer(positionals);
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
