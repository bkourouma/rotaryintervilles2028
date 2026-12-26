// Sponsors d'essai de la page « Partenaires » et de l'accueil, créés par les services du serveur.
//   npx tsx tests/pages/peupler-partenaires.ts --sponsors 0|1|3|8|12|13|20   (vide d'abord)
//   npx tsx tests/pages/peupler-partenaires.ts --retirer 2             (numéro affiché au semis)
//   npx tsx tests/pages/peupler-partenaires.ts --remettre 2
//   npx tsx tests/pages/peupler-partenaires.ts --vider
// DATABASE_URL et STORAGE_DIR sont à donner dans l'environnement : `.env` n'est pas lu, pour
// ne jamais toucher à la base de travail. Tout est fictif, logos compris (dessinés ici).
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import sharp from "sharp";

import { creerCompte } from "@/server/comptes";
import { db } from "@/server/db";
import { chargerProfil } from "@/server/projet/profil";
import type { FormatInteret } from "@/server/validation/constantes";
import { versProfilSponsoring, type ProfilSponsoring } from "@/server/sponsors/droits";
import { definir } from "@/server/sponsors/engagements";
import { ajouterContact } from "@/server/sponsors/entreprises/contacts";
import { changerEtape, creerEntreprise } from "@/server/sponsors/entreprises/entreprises";
import { enregistrerLogo, retirerLogo } from "@/server/sponsors/logo";
import { lireSponsorsPublics } from "@/server/sponsors/public";
import { changerMasquage } from "@/server/sponsors/public/affichage";
import { engagementSchema } from "@/server/sponsors/validation/engagements";
import {
  ajoutContactSchema,
  changementEtapeSchema,
  creationEntrepriseSchema,
} from "@/server/sponsors/validation/entreprises";

const DOMAINE = "example.test";
const EMAIL = `sponsors.administration@${DOMAINE}`;
const PREFIXE = "Société Fictive n° ";
const NOMBRES = [0, 1, 3, 8, 12, 13, 20];

/** `null` : aucun engagement enregistré. */
type Format = FormatInteret | null;
const E: Format = "PARTENARIAT_EVENEMENT";
const T: Format = "TABLE_HONNEUR";
const S: Format = "STAND_VILLAGE";
const A: Format = "SOUTIEN_ACTION_INTERET_PUBLIC";
const X: Format = "AUTRE";

const SEMIS: Record<number, Format[]> = {
  0: [],
  1: [T],
  3: [E, E, S],
  8: [E, T, T, T, S, S, A, null],
  12: [E, E, T, T, T, T, S, S, S, A, X, null],
  13: [E, E, T, T, T, T, S, S, S, S, A, X, null],
  20: [E, E, E, T, T, T, T, T, S, S, S, S, S, S, S, A, A, X, null, null],
};

/** Cadrages volontairement différents : très large, très haut, carré, fonds divers. */
const CADRAGES = [
  { l: 1600, h: 400, fond: "#ffffff", format: "png" },
  { l: 900, h: 900, fond: null, format: "png" },
  { l: 500, h: 1400, fond: "#ffffff", format: "jpeg" },
  { l: 1200, h: 800, fond: "#1f3a5f", format: "jpeg" },
  { l: 2000, h: 260, fond: null, format: "webp" },
  { l: 1000, h: 750, fond: "#ffffff", format: "jpeg" },
  { l: 800, h: 800, fond: "#d9a62e", format: "png" },
] as const;

/** Un signe en aplats et le numéro, au ras des bords : un rognage se verrait aussitôt. */
function dessinerLogo(n: number) {
  const { l, h, fond, format } = CADRAGES[(n - 1) % CADRAGES.length];
  const encre = fond === "#1f3a5f" ? "#ffffff" : ["#7a2436", "#1f3a5f", "#2f6b4f"][n % 3];
  const large = l / h >= 2;
  const cote = Math.min(l, h) * (large ? 0.9 : 0.55);
  const bord = Math.min(l, h) * 0.04;
  const signe = [
    `<circle cx="${cote / 2}" cy="${cote / 2}" r="${cote / 2}" fill="${encre}"/>`,
    `<rect width="${cote}" height="${cote}" fill="${encre}"/>`,
    `<path d="M${cote / 2} 0L${cote} ${cote}H0Z" fill="${encre}"/>`,
  ][n % 3];
  const corps = large ? h * 0.42 : Math.min(l, h) * 0.17;
  const libelle = (x: number, y: number, ancre: string) =>
    `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-weight="700" font-size="${corps}" text-anchor="${ancre}" fill="${encre}">FICTIF ${n}</text>`;
  const contenu = large
    ? `<g transform="translate(${bord} ${(h - cote) / 2})">${signe}</g>${libelle(l - bord, h / 2 + corps * 0.35, "end")}`
    : `<g transform="translate(${(l - cote) / 2} ${(h - cote - corps * 1.6) / 2})">${signe}</g>${libelle(l / 2, (h + cote) / 2 + corps * 0.6, "middle")}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}">${fond ? `<rect width="${l}" height="${h}" fill="${fond}"/>` : ""}${contenu}</svg>`;
  const image = sharp(Buffer.from(svg))[format]();
  return image.toBuffer().then((contenuImage) => ({
    nom: `logo-fictif-${n}.${format === "jpeg" ? "jpg" : format}`,
    contenu: contenuImage,
  }));
}

async function administrateur(): Promise<ProfilSponsoring> {
  const existant = await db.compteComite.findUnique({ where: { email: EMAIL }, select: { id: true } });
  // Mot de passe tiré au sort et perdu : ce compte ne sert pas à se connecter.
  const { id } =
    existant ??
    (await creerCompte(
      {
        email: EMAIL,
        nom: "Administration Fictive",
        role: "ADMINISTRATEUR",
        motDePasse: `${randomBytes(18).toString("base64url")}aA1!`,
      },
      "script:peupler-partenaires",
    ));
  const profil = await chargerProfil(id);
  assert(profil?.actif && profil.role === "ADMINISTRATEUR", "administrateur d'essai inutilisable");
  return versProfilSponsoring(profil);
}

async function semer(n: number, format: Format, profil: ProfilSponsoring) {
  const { id: entrepriseId } = await creerEntreprise(
    creationEntrepriseSchema.parse({
      raisonSociale: `${PREFIXE}${n}`,
      // Un nom très long et un sponsor sans site, pour essayer la mise en page.
      nomPublic:
        n === 4
          ? "Compagnie Fictive Au Nom Remarquablement Long Des Lagunes Et Des Savanes"
          : undefined,
      siteWeb: n % 3 === 0 ? undefined : `https://societe-fictive-${n}.${DOMAINE}/`,
      notes: "NOTE-INTERNE-FICTIVE",
    }),
    profil,
  );
  await ajouterContact(
    ajoutContactSchema.parse({
      entrepriseId,
      nom: "CONTACT-SECRET",
      prenoms: "Fictif",
      email: `contact.secret.${n}@${DOMAINE}`,
      telephone: `07 00 00 99 ${String(n).padStart(2, "0")}`,
      principal: true,
    }),
    profil,
  );
  if (format) {
    await definir(
      engagementSchema.parse({
        entrepriseId,
        format,
        libelleAutre: format === "AUTRE" ? "LIBELLE-INTERNE-FICTIF" : undefined,
        nature: "NUMERAIRE",
        // Reconnaissable : ne doit jamais sortir du serveur.
        montantPromisFcfa: 7_654_300 + n,
      }),
      profil,
    );
  }
  await enregistrerLogo(profil, entrepriseId, await dessinerLogo(n));
  await changerEtape(changementEtapeSchema.parse({ entrepriseId, etape: "CONFIRME" }), profil);
}

async function vider(profil: ProfilSponsoring) {
  const entreprises = await db.entreprise.findMany({
    where: { raisonSociale: { startsWith: PREFIXE } },
    select: { id: true, logo: { select: { id: true } } },
  });
  for (const { id, logo } of entreprises) if (logo) await retirerLogo(profil, id);
  const where = { entrepriseId: { in: entreprises.map(({ id }) => id) } };
  await db.$transaction([
    db.engagementSponsor.deleteMany({ where }),
    db.changementEtape.deleteMany({ where }),
    db.contactSponsor.deleteMany({ where }),
    db.entreprise.deleteMany({ where: { id: where.entrepriseId } }),
  ]);
  return entreprises.length;
}

const publics = async () =>
  (await lireSponsorsPublics()).reduce((total, { sponsors }) => total + sponsors.length, 0);

async function basculer(numero: string, masquee: boolean, profil: ProfilSponsoring) {
  const cible = await db.entreprise.findFirst({
    where: { raisonSociale: `${PREFIXE}${numero}` },
    select: { id: true },
  });
  if (!cible) throw new Error(`Aucun sponsor d'essai n° ${numero}.`);
  await changerMasquage(profil, { entrepriseId: cible.id, masquee });
  console.log(`${masquee ? "Retiré" : "Remis"} : ${PREFIXE}${numero}.`);
}

async function principal() {
  const { values } = parseArgs({
    options: {
      sponsors: { type: "string" },
      retirer: { type: "string" },
      remettre: { type: "string" },
      vider: { type: "boolean", default: false },
    },
  });
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusé : NODE_ENV vaut « production ».");
  }
  for (const nom of ["DATABASE_URL", "STORAGE_DIR"]) {
    if (!process.env[nom]) throw new Error(`${nom} n'est pas renseignée dans l'environnement.`);
  }
  const nombre = values.sponsors === undefined ? null : Number(values.sponsors);
  if (nombre !== null && !NOMBRES.includes(nombre)) {
    throw new Error(`--sponsors : ${NOMBRES.join(", ")}.`);
  }
  if (nombre === null && !values.vider && !values.retirer && !values.remettre) {
    throw new Error("Rien à faire : --sponsors, --retirer, --remettre ou --vider.");
  }

  const profil = await administrateur();
  if (values.vider || nombre !== null) console.log(`Effacé : ${await vider(profil)} sponsors.`);
  if (nombre !== null) {
    const semis = SEMIS[nombre];
    assert.equal(semis.length, nombre);
    for (const [i, format] of semis.entries()) await semer(i + 1, format, profil);
  }
  if (values.retirer) await basculer(values.retirer, true, profil);
  if (values.remettre) await basculer(values.remettre, false, profil);
  console.log(`Sponsors publics : ${await publics()}.`);
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
