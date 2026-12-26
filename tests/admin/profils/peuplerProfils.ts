// Comptes et profils d'essai, créés par les services du moteur.
//   npx tsx tests/admin/profils/peuplerProfils.ts <fichier des identifiants>
// Le fichier est ignoré par git (sous coverage/) ou hors du dépôt. Tout est fictif ; seuls les
// comptes `profil-…@example.test` sont touchés. Relancer réécrit les mêmes profils.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

import sharp from "sharp";

import { hacherMotDePasse } from "@/server/auth/motDePasse";
import { creerCompte } from "@/server/comptes";
import { db } from "@/server/db";

const BIO =
  "Biographie entièrement fictive, rédigée pour essayer la mise en page des profils du comité.\nSeconde ligne d’essai.";

/** `etat` : ce que le profil doit montrer. */
const COMPTES = [
  { cle: "admin", nom: "Fictif Admin Profils", role: "ADMINISTRATEUR", etat: "vide" },
  { cle: "public", nom: "Fictif Public", role: "MEMBRE", etat: "public" },
  { cle: "sans-photo", nom: "Fictif Sans Photo", role: "MEMBRE", etat: "sans-photo" },
  { cle: "partiel", nom: "Fictif Partiel", role: "MEMBRE", etat: "partiel" },
  { cle: "masque", nom: "Fictif Masqué", role: "MEMBRE", etat: "masque" },
] as const;

async function main() {
  const sortie = process.argv[2];
  const dans = sortie ? relative(process.cwd(), resolve(sortie)).replaceAll("\\", "/") : "";
  const ignore = dans.startsWith("coverage/") || dans.startsWith("..") || isAbsolute(dans);
  if (!sortie || !ignore) throw new Error("Indiquez un fichier sous coverage/ ou hors du dépôt.");
  if (process.env.NODE_ENV === "production") throw new Error("Refusé en production.");

  // Import différé : le stockage lit son réglage au chargement.
  const { enregistrerPhoto } = await import("@/server/profils/photo");
  const { chargerProfil } = await import("@/server/projet/profil");

  const identifiants: Record<string, { email: string; motDePasse: string; id: string }> = {};
  for (const compte of COMPTES) {
    const email = `profil-${compte.cle}@example.test`;
    const motDePasse = `Essai-${randomBytes(12).toString("base64url")}`;
    const existant = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
    const id =
      existant?.id ??
      (await creerCompte({ email, nom: compte.nom, role: compte.role, motDePasse }, "essai")).id;
    await db.compteComite.update({
      where: { id },
      data: { ...(await hacherMotDePasse(motDePasse)), role: compte.role, actif: true },
    });
    identifiants[compte.cle] = { email, motDePasse, id };
    if (compte.etat === "vide") continue;

    const partiel = compte.etat === "partiel";
    const data = {
      nom: "Essai",
      prenoms: compte.nom,
      fonctionComite: partiel ? null : "Fonction fictive",
      clubRotary: "Club Fictif Horizon",
      biographie: partiel ? null : BIO,
      telephone: "+2250700000000",
      emailContact: email,
      // Masqué pendant l'envoi de la photo : hors de Next, le moteur ne peut pas rafraîchir
      // la page publique, et il ne le tente pas pour un profil masqué.
      masqueLe: new Date(),
    };
    await db.profilComite.upsert({
      where: { compteId: id },
      create: { compteId: id, ...data },
      update: data,
    });
    if (compte.etat === "public" || compte.etat === "masque") {
      const image = await sharp({
        create: { width: 600, height: 600, channels: 3, background: "#7a8f6a" },
      })
        .jpeg()
        .toBuffer();
      await enregistrerPhoto(id, image, (await chargerProfil(id))!);
    }
    if (compte.etat !== "masque") {
      await db.profilComite.update({ where: { compteId: id }, data: { masqueLe: null } });
    }
  }
  writeFileSync(sortie, JSON.stringify(identifiants, null, 2));
  console.log(`Profils d'essai prêts : ${COMPTES.length} comptes.`);
}

main()
  .catch((erreur) => {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
