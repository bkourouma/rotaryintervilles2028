// Profils d'essai de la page publique « Comité », créés par les services du serveur.
//   npx tsx tests/pages/peupler-comite.ts --profils 0|1|3|12|40   (vide d'abord)
//   npx tsx tests/pages/peupler-comite.ts --masquer 2             (numéro affiché au semis)
//   npx tsx tests/pages/peupler-comite.ts --reafficher 2
//   npx tsx tests/pages/peupler-comite.ts --vider
// DATABASE_URL et STORAGE_DIR sont à donner dans l'environnement : `.env` n'est pas lu, pour
// ne jamais toucher à la base de travail. Tout est fictif, photos comprises (dessinées ici).
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import sharp from "sharp";

import { creerCompte } from "@/server/comptes";
import { db } from "@/server/db";
import { lireProfilsPublics } from "@/server/profils/lectures";
import { enregistrerPhoto, retirerPhoto } from "@/server/profils/photo";
import { definirMasquage, modifierProfil, ordonnerProfil } from "@/server/profils/services";
import { profilSchema } from "@/server/profils/validation";
import { ajouterAppartenance } from "@/server/projet/appartenances";
import { chargerProfil, type Profil } from "@/server/projet/profil";
import type { CommissionId } from "@/server/projet/referentiel";

const DOMAINE = "example.test";
const ACTEUR = "script:peupler-comite";
const NOMBRES = [0, 1, 3, 12, 40];

type Siege = [CommissionId, "RESPONSABLE" | "MEMBRE"];
interface Semis {
  sieges: Siege[];
  nom?: string;
  prenoms?: string;
  fonction?: string;
  club?: string;
}

const EN_LETTRES = [
  "Un", "Deux", "Trois", "Quatre", "Cinq", "Six", "Sept", "Huit", "Neuf", "Dix",
  "Onze", "Douze", "Treize", "Quatorze", "Quinze", "Seize", "Dix-Sept", "Dix-Huit",
  "Dix-Neuf", "Vingt",
];
const PRENOMS = ["Membre Fictif", "Membre Fictive", "Fictif", "Personne Fictive"];
const CLUBS = ["Rotary Club Fictif Étoilé", "Rotary Club Fictif des Lagunes", "Club Fictif Baobab", ""];
const FONCTIONS = [
  "Fonction fictive",
  "Chargé fictif du suivi",
  "Référente fictive des équipes",
  "Coordination fictive",
];
const PHRASES = [
  "Biographie entièrement fictive, écrite pour essayer la page du comité.",
  "Ce membre n’existe pas : son parcours, son club et sa photo ont été inventés par un script.",
  "Il aime les rivages verts, les plans bien dessinés et les réunions qui finissent à l’heure.",
  "En 2024, 150 000 cabosses imaginaires ont été comptées sous sa conduite.",
];

const NOM_LONG = "Fictif-Au-Nom-Extrêmement-Long-Pour-Essayer-La-Mise-En-Page-Du-Comité-De-Daloa";
const FONCTION_LONGUE =
  "Responsable fictive de la coordination générale des équipes d’accueil et des navettes d’essai";

const responsable = (commission: CommissionId): Semis => ({ sieges: [[commission, "RESPONSABLE"]] });
const membre = (commission: CommissionId): Semis => ({ sieges: [[commission, "MEMBRE"]] });
const bureau = (fonction: string): Semis => ({ sieges: [], fonction });

const LONG: Semis = {
  sieges: [["accueil-hebergement", "RESPONSABLE"]],
  nom: NOM_LONG,
  prenoms: "Marie-Fictive Anne-Exemple",
  fonction: FONCTION_LONGUE,
  club: "Rotary Club Fictif au Nom Remarquablement Long de la Ville d’Essai et de ses Environs",
};
const PLUSIEURS: Semis = {
  sieges: [
    ["finances", "MEMBRE"],
    ["transport", "RESPONSABLE"],
    ["protocole", "MEMBRE"],
  ],
};

const SEMIS: Record<number, Semis[]> = {
  0: [],
  // Dans le dernier pôle : le seul visage de la page ne doit pas être en bas.
  1: [{ ...responsable("accueil-hebergement"), fonction: "Responsable fictive de l’accueil" }],
  3: [
    bureau("Présidence fictive du comité"),
    responsable("action-interet-public"),
    membre("action-interet-public"),
  ],
  12: [
    bureau("Présidence fictive du comité"),
    bureau("Coordination générale fictive"),
    LONG,
    PLUSIEURS,
    responsable("finances"),
    responsable("communication-marketing"),
    membre("communication-marketing"),
    membre("communication-marketing"),
    membre("action-interet-public"),
    membre("scientifique"),
    responsable("gala-restauration"),
    membre("gala-restauration"),
  ],
  40: [
    bureau("Présidence fictive du comité"),
    bureau("Conseil spécial fictif"),
    bureau("Vice-présidence fictive"),
    bureau("Coordination générale fictive"),
    LONG,
    PLUSIEURS,
    ...(
      [
        ["gouvernance-conformite", 2],
        ["administration-secretariat", 1],
        ["finances", 2],
        ["sponsoring-partenariats", 3],
        ["communication-marketing", 5],
        ["action-interet-public", 3],
        ["protocole", 2],
        ["logistique-technique", 3],
        ["gala-restauration", 2],
      ] as [CommissionId, number][]
    ).flatMap(([commission, membres]) => [
      responsable(commission),
      ...Array.from({ length: membres }, () => membre(commission)),
    ]),
    // Une commission sans responsable ; « scientifique » et « tourisme » restent vides.
    membre("accueil-hebergement"),
    membre("transport"),
  ],
};

const de = <T>(liste: readonly T[], i: number): T => liste[i % liste.length];
const enLettres = (i: number) =>
  i < 20 ? EN_LETTRES[i] : `${i < 30 ? "Vingt" : "Trente"}-${EN_LETTRES[i % 10]}`;

/** Une silhouette en aplats, dans un cadrage volontairement différent d'un membre à l'autre. */
function dessinerPhoto(i: number): Promise<Buffer> {
  const peau = de(["#8a5a3b", "#6b4226", "#a9744f", "#54331f", "#c08a62"], i);
  const fond = de(["#b9cfd6", "#e9dcc3", "#4d5b66", "#d8e3c4", "#f1efe9", "#a65f45", "#27343b"], i);
  const habit = de(["#1f3a5f", "#f4f4f0", "#7a2436", "#2f6b4f", "#d9a62e"], i + (i >> 2));
  const cheveux = de(["#1b1512", "#2b211c", "#6d6a67"], i >> 1);
  // Largeur, hauteur, centre et taille du sujet.
  const [l, h, x, y, t] = de(
    [
      [900, 1350, 0.5, 0.42, 1], // portrait
      [1600, 900, 0.36, 0.45, 0.8], // paysage, sujet à gauche
      [1000, 1000, 0.5, 0.52, 1.7], // très serré
      [1500, 1000, 0.62, 0.55, 0.62], // sujet loin et à droite
      [1080, 1920, 0.52, 0.5, 1.15], // téléphone debout
      [800, 700, 0.42, 0.36, 0.9], // petit et haut
      [1200, 1200, 0.66, 0.6, 0.85], // carré, décentré
    ] as const,
    i,
  );
  const cx = l * x;
  const cy = h * y;
  const r = Math.min(l, h) * 0.2 * t;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}">
    <rect width="${l}" height="${h}" fill="${fond}"/>
    <rect x="${i % 2 ? 0 : l * 0.72}" width="${l * 0.28}" height="${h}" fill="#000" opacity="0.08"/>
    <path d="M${cx - r * 2} ${h + 10} C${cx - r * 2} ${cy + r * 1.5} ${cx - r} ${cy + r * 1.35} ${cx} ${cy + r * 1.35} S${cx + r * 2} ${cy + r * 1.5} ${cx + r * 2} ${h + 10}Z" fill="${habit}"/>
    <rect x="${cx - r * 0.38}" y="${cy + r * 0.5}" width="${r * 0.76}" height="${r * 1.1}" rx="${r * 0.3}" fill="${peau}"/>
    <ellipse cx="${cx}" cy="${cy - r * 0.18}" rx="${r * (i % 3 ? 0.9 : 1.15)}" ry="${r * (i % 3 ? 1.08 : 1.25)}" fill="${cheveux}"/>
    <ellipse cx="${cx}" cy="${cy + r * 0.12}" rx="${r * 0.78}" ry="${r}" fill="${peau}"/>
    <circle cx="${cx - r * 0.3}" cy="${cy}" r="${r * 0.08}" fill="#1b1512"/>
    <circle cx="${cx + r * 0.3}" cy="${cy}" r="${r * 0.08}" fill="#1b1512"/>
    <path d="M${cx - r * 0.3} ${cy + r * 0.5} Q${cx} ${cy + r * 0.75} ${cx + r * 0.3} ${cy + r * 0.5}" fill="none" stroke="#fff" stroke-width="${r * 0.1}" stroke-linecap="round"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

/**
 * Les services finissent par `revalidatePath`, qui n'existe que dans Next : hors de lui, elle
 * lève APRÈS la validation en base et l'écriture des fichiers. Seule cette erreur est ignorée ;
 * la page, rendue à la demande, n'en dépend pas.
 */
async function ecrire(operation: Promise<unknown>): Promise<void> {
  try {
    await operation;
  } catch (erreur) {
    if (!(erreur instanceof Error && erreur.message.includes("static generation store missing"))) {
      throw erreur;
    }
  }
}

const emailDe = (cle: string) => `comite.${cle}@${DOMAINE}`;

async function compte(cle: string, nom: string, role: "ADMINISTRATEUR" | "MEMBRE" = "MEMBRE") {
  // Mot de passe tiré au sort et perdu : ces comptes ne servent pas à se connecter.
  const motDePasse = `${randomBytes(18).toString("base64url")}aA1!`;
  const { id } = await creerCompte({ email: emailDe(cle), nom, role, motDePasse }, ACTEUR);
  return id;
}

async function administrateur(): Promise<Profil> {
  const email = emailDe("administration");
  const existant = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
  const id = existant?.id ?? (await compte("administration", "Administration Fictive", "ADMINISTRATEUR"));
  const profil = await chargerProfil(id);
  assert(profil?.actif && profil.role === "ADMINISTRATEUR", "administrateur d'essai inutilisable");
  return profil;
}

function champs(i: number, { nom, prenoms, fonction, club }: Semis) {
  // De 1 à 4 phrases ; une biographie sur six atteint presque la longueur maximale.
  const biographie =
    i % 6 === 2
      ? Array.from({ length: 4 }, () => PHRASES.slice(0, 3).join(" ")).join("\n\n")
      : [PHRASES[0], ...PHRASES.slice(1, 1 + ((i * 3) % 4))].join(i % 2 ? "\n\n" : " ") +
        " Fin de la biographie d’essai.";
  const numero = String(i + 1).padStart(2, "0");
  return profilSchema.parse({
    nom: nom ?? enLettres(i),
    prenoms: prenoms ?? de(PRENOMS, i),
    fonctionComite: fonction ?? de(FONCTIONS, i),
    clubRotary: club ?? de(CLUBS, i),
    biographie: biographie.slice(0, 1190),
    ville: "Ville Jamais Affichée",
    // Reconnaissables : aucune ne doit sortir du serveur.
    telephone: `07 00 00 00 ${numero}`,
    whatsapp: `05 00 00 00 ${numero}`,
    emailContact: `coordonnee.secrete.${numero}@${DOMAINE}`,
  });
}

async function semerMembre(i: number, semis: Semis, admin: Profil): Promise<string> {
  const id = await compte(String(i + 1), `Compte Fictif ${i + 1}`);
  await ecrire(modifierProfil(id, champs(i, semis), admin));
  for (const [commission, role] of semis.sieges) {
    await ajouterAppartenance({ compteId: id, commission, role }, admin);
  }
  await ecrire(enregistrerPhoto(id, await dessinerPhoto(i), admin));
  return id;
}

/** Deux profils qui ne doivent JAMAIS paraître : l'un sans biographie, l'autre masqué. */
async function semerTemoins(admin: Profil) {
  const incomplet = await compte("temoin-incomplet", "Témoin Incomplet");
  await ecrire(
    modifierProfil(
      incomplet,
      profilSchema.parse({ nom: "Jamais Publié", prenoms: "Témoin Incomplet", fonctionComite: "Aucune" }),
      admin,
    ),
  );
  await ecrire(enregistrerPhoto(incomplet, await dessinerPhoto(3), admin));
  const masque = await semerMembre(98, { ...membre("transport"), nom: "Jamais Publié", prenoms: "Témoin Masqué" }, admin);
  await ecrire(definirMasquage(masque, true, admin));
}

async function vider() {
  const comptes = await db.compteComite.findMany({
    where: { email: { startsWith: "comite.", endsWith: `@${DOMAINE}` } },
    select: { id: true },
  });
  if (comptes.length === 0) return 0;
  const admin = await administrateur();
  for (const { id } of comptes) await ecrire(retirerPhoto(id, admin));
  const ids = comptes.map(({ id }) => id);
  await db.$transaction([
    db.appartenanceCommission.deleteMany({ where: { compteId: { in: ids } } }),
    db.profilComite.deleteMany({ where: { compteId: { in: ids } } }),
    db.compteComite.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

async function publies(): Promise<number> {
  const { poles, sansCommission } = await lireProfilsPublics();
  const photos = poles.flatMap(({ commissions }) =>
    commissions.flatMap(({ profils }) => profils.map(({ photoId }) => photoId)),
  );
  return new Set([...photos, ...sansCommission.map(({ photoId }) => photoId)]).size;
}

async function basculer(numero: string, masque: boolean) {
  const cible = await db.compteComite.findUnique({
    where: { email: emailDe(numero) },
    select: { id: true, profil: { select: { prenoms: true, nom: true, photoId: true } } },
  });
  if (!cible) throw new Error(`Aucun profil d'essai n° ${numero}.`);
  await ecrire(definirMasquage(cible.id, masque, await administrateur()));
  const { prenoms, nom, photoId } = cible.profil!;
  console.log(`${masque ? "Masqué" : "Réaffiché"} : ${prenoms} ${nom} (photo ${photoId}).`);
}

async function principal() {
  const { values } = parseArgs({
    options: {
      profils: { type: "string" },
      masquer: { type: "string" },
      reafficher: { type: "string" },
      vider: { type: "boolean", default: false },
    },
  });
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusé : NODE_ENV vaut « production ».");
  }
  for (const nom of ["DATABASE_URL", "STORAGE_DIR"]) {
    if (!process.env[nom]) throw new Error(`${nom} n'est pas renseignée dans l'environnement.`);
  }
  const nombre = values.profils === undefined ? null : Number(values.profils);
  if (nombre !== null && !NOMBRES.includes(nombre)) {
    throw new Error(`--profils : ${NOMBRES.join(", ")}.`);
  }
  if (nombre === null && !values.vider && !values.masquer && !values.reafficher) {
    throw new Error("Rien à faire : --profils, --masquer, --reafficher ou --vider.");
  }

  if (values.vider || nombre !== null) console.log(`Effacé : ${await vider()} comptes d'essai.`);
  if (nombre !== null) {
    const admin = await administrateur();
    const semis = SEMIS[nombre];
    assert.equal(semis.length, nombre);
    for (const [i, un] of semis.entries()) {
      const id = await semerMembre(i, un, admin);
      // Les deux premiers sont placés en tête par un administrateur.
      if (i < 2) await ecrire(ordonnerProfil({ compteId: id, ordre: i }, admin));
    }
    await semerTemoins(admin);
    assert.equal(await publies(), nombre);
  }
  if (values.masquer) await basculer(values.masquer, true);
  if (values.reafficher) await basculer(values.reafficher, false);
  console.log(`Profils publiés : ${await publies()}.`);
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
