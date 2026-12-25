// Lecture minimale d'une archive ZIP en mémoire : la liste de ses entrées et le contenu
// d'une petite entrée. Rien n'est jamais extrait sur le disque.
//
// Tout ce qui sort de l'ordinaire (ZIP64, chiffrement, volumes, octets ajoutés avant ou
// après, doublons) est refusé : un document bureautique n'en a pas besoin, et ces cas
// servent à faire lire deux contenus différents à deux logiciels.
import { inflateRawSync } from "node:zlib";

const ENTREES_MAX = 10_000;
/** Borne la décompression : un manifeste fait quelques Ko. */
const TAILLE_LUE_MAX = 1024 * 1024;

const SIGNATURE_LOCALE = 0x04034b50;
const SIGNATURE_CENTRALE = 0x02014b50;
const SIGNATURE_FIN = 0x06054b50;
const TAILLE_FIN = 22;

interface Entree {
  nom: string;
  methode: number;
  tailleCompressee: number;
  position: number;
}

export interface Archive {
  noms: string[];
  /** Entrée placée au tout début du fichier. */
  premiere: { nom: string; compressee: boolean };
  /** Contenu d'une entrée, ou `null` si elle est absente, trop grande ou illisible. */
  lire(nom: string): Buffer | null;
}

function lireRepertoire(contenu: Buffer): Entree[] | null {
  // Fin du répertoire : cherchée depuis la fin, un commentaire pouvant la suivre.
  let fin = contenu.length - TAILLE_FIN;
  const limite = Math.max(0, fin - 0xffff);
  while (fin >= limite && contenu.readUInt32LE(fin) !== SIGNATURE_FIN) fin--;
  if (fin < limite) return null;

  const nombre = contenu.readUInt16LE(fin + 10);
  const taille = contenu.readUInt32LE(fin + 12);
  const debut = contenu.readUInt32LE(fin + 16);
  if (
    contenu.readUInt32LE(fin + 4) !== 0 ||
    contenu.readUInt16LE(fin + 8) !== nombre ||
    nombre === 0 ||
    nombre > ENTREES_MAX ||
    debut + taille !== fin ||
    fin + TAILLE_FIN + contenu.readUInt16LE(fin + 20) !== contenu.length
  ) {
    return null;
  }

  const entrees: Entree[] = [];
  let curseur = debut;
  for (let i = 0; i < nombre; i++) {
    if (contenu.readUInt32LE(curseur) !== SIGNATURE_CENTRALE) return null;
    // Bit 0 : entrée chiffrée.
    if (contenu.readUInt16LE(curseur + 8) & 1) return null;
    const longueurNom = contenu.readUInt16LE(curseur + 28);
    entrees.push({
      nom: contenu.toString("utf8", curseur + 46, curseur + 46 + longueurNom),
      methode: contenu.readUInt16LE(curseur + 10),
      tailleCompressee: contenu.readUInt32LE(curseur + 20),
      position: contenu.readUInt32LE(curseur + 42),
    });
    curseur +=
      46 +
      longueurNom +
      contenu.readUInt16LE(curseur + 30) +
      contenu.readUInt16LE(curseur + 32);
  }
  if (curseur !== fin) return null;
  // Deux entrées de même nom, à la casse près : lecture ambiguë.
  if (new Set(entrees.map(({ nom }) => nom.toLowerCase())).size !== entrees.length) return null;
  return entrees;
}

function extraire(contenu: Buffer, entree: Entree): Buffer | null {
  const { position, methode, tailleCompressee, nom } = entree;
  if (contenu.readUInt32LE(position) !== SIGNATURE_LOCALE) return null;
  const longueurNom = contenu.readUInt16LE(position + 26);
  if (contenu.toString("utf8", position + 30, position + 30 + longueurNom) !== nom) return null;
  const debut = position + 30 + longueurNom + contenu.readUInt16LE(position + 28);
  if (debut + tailleCompressee > contenu.length || tailleCompressee > TAILLE_LUE_MAX) return null;
  const donnees = contenu.subarray(debut, debut + tailleCompressee);
  if (methode === 0) return donnees;
  return methode === 8 ? inflateRawSync(donnees, { maxOutputLength: TAILLE_LUE_MAX }) : null;
}

/** Une lecture hors limites ou une décompression refusée rend l'archive invalide. */
function sansLever<T>(lecture: () => T | null): T | null {
  try {
    return lecture();
  } catch {
    return null;
  }
}

/** Archive ZIP bien formée, ou `null`. */
export function lireArchive(contenu: Buffer): Archive | null {
  return sansLever(() => {
    if (contenu.readUInt32LE(0) !== SIGNATURE_LOCALE) return null;
    const entrees = lireRepertoire(contenu);
    const premiere = entrees?.find(({ position }) => position === 0);
    if (!entrees || !premiere) return null;
    return {
      noms: entrees.map(({ nom }) => nom),
      premiere: { nom: premiere.nom, compressee: premiere.methode !== 0 },
      lire: (nom) => {
        const entree = entrees.find((e) => e.nom === nom);
        return entree ? sansLever(() => extraire(contenu, entree)) : null;
      },
    };
  });
}
