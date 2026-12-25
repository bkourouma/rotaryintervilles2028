// Stockage sur le disque du serveur, dans STORAGE_DIR (défaut : ./storage).
import { mkdir, open, realpath, unlink } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import type { Stockage } from "./index";

/** Dossiers servis au public, ou effacés à chaque construction du site. */
const DOSSIERS_INTERDITS = ["public", ".next"];

export class ErreurStockage extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurStockage";
  }
}

// Seule forme acceptée : ni séparateur, ni point, donc aucun chemin possible.
const NOM_STOCKAGE = /^[0-9a-f]{32}$/;

const contient = (parent: string, enfant: string) => {
  const chemin = relative(parent, enfant);
  return chemin !== ".." && !chemin.startsWith(`..${sep}`) && !isAbsolute(chemin);
};

const cheminReel = (chemin: string) => realpath(chemin).catch(() => chemin);

// `turbopackIgnore` : sans lui, un chemin inconnu à la construction ferait embarquer tout
// le projet dans la liste des fichiers du serveur.
const racine = () => process.cwd();

async function dossierDeStockage(): Promise<string> {
  const demande = process.env.STORAGE_DIR?.trim() || "storage";
  const dossier = resolve(/* turbopackIgnore: true */ racine(), demande);
  const interdits = DOSSIERS_INTERDITS.map((nom) =>
    resolve(/* turbopackIgnore: true */ racine(), nom),
  );
  const refuser = (chemin: string, parmi: string[]) => {
    if (parmi.some((interdit) => contient(interdit, chemin))) {
      throw new ErreurStockage("STORAGE_DIR ne peut pas être sous public/ ni .next/.");
    }
  };
  // Avant toute création, puis après avoir suivi les liens symboliques.
  refuser(dossier, interdits);
  await mkdir(dossier, { recursive: true, mode: 0o700 });
  const reel = await cheminReel(dossier);
  refuser(reel, await Promise.all(interdits.map(cheminReel)));
  return reel;
}

async function cheminDe(nom: string): Promise<string> {
  if (!NOM_STOCKAGE.test(nom)) throw new ErreurStockage("Nom de stockage invalide.");
  return join(/* turbopackIgnore: true */ await dossierDeStockage(), nom);
}

const absent = (erreur: unknown) =>
  typeof erreur === "object" && erreur !== null && "code" in erreur && erreur.code === "ENOENT";

export const stockageDisque: Stockage = {
  async ecrire(nom, contenu) {
    const chemin = await cheminDe(nom);
    // `wx` : n'écrase jamais un fichier existant. 0600 : ni lisible par d'autres comptes
    // du serveur, ni exécutable.
    const fichier = await open(/* turbopackIgnore: true */ chemin, "wx", 0o600);
    try {
      await fichier.writeFile(contenu);
      await fichier.sync();
    } catch (erreur) {
      await fichier.close();
      await unlink(/* turbopackIgnore: true */ chemin).catch(() => {});
      throw erreur;
    }
    await fichier.close();
  },

  async lire(nom) {
    const chemin = await cheminDe(nom);
    try {
      const fichier = await open(/* turbopackIgnore: true */ chemin, "r");
      const { size } = await fichier.stat();
      return {
        taille: size,
        // Ferme le fichier à la fin, ou si le navigateur abandonne.
        flux: fichier.readableWebStream({ autoClose: true }) as ReadableStream<Uint8Array>,
      };
    } catch (erreur) {
      if (absent(erreur)) return null;
      throw erreur;
    }
  },

  async supprimer(nom) {
    const chemin = await cheminDe(nom);
    await unlink(/* turbopackIgnore: true */ chemin).catch((erreur: unknown) => {
      if (!absent(erreur)) throw erreur;
    });
  },
};
