/** Socle des tests des profils. À importer EN PREMIER (base et stockage de test). */
import { viderProjet } from "../projet/helpers";

import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll } from "vitest";

export const DOSSIER = mkdtempSync(join(tmpdir(), "daloa-profils-"));
process.env.STORAGE_DIR = DOSSIER;
afterAll(() => rmSync(DOSSIER, { recursive: true, force: true }));

export const fichiersStockes = () => readdirSync(DOSSIER).sort();

export async function viderProfils(): Promise<void> {
  const { db } = await import("@/server/db");
  const { reinitialiserEnvois } = await import("@/server/profils/limite");
  reinitialiserEnvois();
  await db.profilComite.deleteMany();
  await viderProjet();
  for (const nom of readdirSync(DOSSIER)) rmSync(join(DOSSIER, nom));
}

export const BIOGRAPHIE = "Biographie entièrement fictive, rédigée pour les tests. ".repeat(2);

export const CHAMPS_COMPLETS = {
  nom: "Essai",
  prenoms: "Membre Fictif",
  fonctionComite: "Fonction fictive",
  biographie: BIOGRAPHIE,
};

export const COORDONNEES = {
  telephone: "0700000011",
  emailContact: "contact-fictif@example.test",
  whatsapp: "0700000012",
};

/** Profil écrit directement en base, complet par défaut (sans fichiers sur le disque). */
export async function profilEnBase(
  compteId: string,
  surcharges: Record<string, unknown> = {},
) {
  const { db } = await import("@/server/db");
  return db.profilComite.create({
    data: {
      compteId,
      ...CHAMPS_COMPLETS,
      photoId: randomBytes(16).toString("hex"),
      ...surcharges,
    },
  });
}

export function image(largeur = 300, hauteur = 200) {
  return sharp({
    create: { width: largeur, height: hauteur, channels: 3, background: "#336699" },
  });
}

const HOTE = "site.example.test";

export function envoi(
  contenu: Uint8Array,
  { compteId, entetes }: { compteId?: string; entetes?: Record<string, string> } = {},
): Request {
  const corps = new FormData();
  corps.set("fichier", new File([new Uint8Array(contenu)], "photo-fictive.jpg"));
  const cible = compteId ? `?compteId=${compteId}` : "";
  return new Request(`https://${HOTE}/api/profils/photo${cible}`, {
    method: "POST",
    headers: { origin: `https://${HOTE}`, host: HOTE, ...entetes },
    body: corps,
  });
}
