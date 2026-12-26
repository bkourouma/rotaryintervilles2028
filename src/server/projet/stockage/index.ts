// Stockage des fichiers privés du comité : pièces jointes et bibliothèque de documents.
//
// AUCUN droit n'est vérifié ici : l'appelant l'a fait, avec un objet relu en base. Ne
// jamais ajouter "use server" dans ce dossier.
//
// Route d'envoi (POST), dans cet ordre — le corps n'est lu qu'une fois tout vérifié :
//
//   if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
//   const profil = await profilConnecte();
//   if (!profil) return refusEnvoi(401, "Accès refusé.");
//   // … relire l'objet désigné par l'URL et vérifier le droit (403 ou 404) …
//   const envoi = await lireEnvoi(request, TAILLE_MAX_PIECE_JOINTE);
//   if (!envoi.ok) return envoi.reponse;
//   const piece = await avecFichier(
//     { ...envoi.fichier, tailleMax: TAILLE_MAX_PIECE_JOINTE },
//     (fichier) => db.$transaction(async (tx) => { … nomStockage: fichier.nomStockage … }),
//   );
//
// Route de téléchargement (GET) : session, droit, puis `reponseTelechargement(fichier)`.
import { createHash, randomBytes } from "node:crypto";

import { ErreurMetier } from "@/server/inscriptions/executer";

import { stockageDisque } from "./disque";
import { assainirNom } from "./nom";
import { contenuConforme } from "./signature";
import { extensionAdmise, messageTropGros, TYPES_FICHIER, type MimeFichier } from "./types";

export { ErreurStockage } from "./disque";
export { lireEnvoi, memeOrigine, ORIGINE_REFUSEE, refusEnvoi, type Envoi } from "./envoi";
export { assainirNom } from "./nom";
export { reponseTelechargement } from "./reponse";
export * from "./types";

/** Support de stockage. Les noms sont produits par `enregistrerFichier`, jamais reçus. */
export interface Stockage {
  /** Écrit un nouveau fichier ; échoue si le nom existe. */
  ecrire(nom: string, contenu: Uint8Array): Promise<void>;
  /** Contenu en flux, ou `null` si le fichier n'existe pas. */
  lire(nom: string): Promise<{ taille: number; flux: ReadableStream<Uint8Array> } | null>;
  /** Sans effet si le fichier n'existe pas. */
  supprimer(nom: string): Promise<void>;
}

let stockageCourant: Stockage = stockageDisque;

export function obtenirStockage(): Stockage {
  return stockageCourant;
}

/** Remplace le support (tests, futur stockage distant). */
export function definirStockage(stockage: Stockage): void {
  stockageCourant = stockage;
}

export const MESSAGES_FICHIER = {
  VIDE: "Ce fichier est vide.",
  TYPE_REFUSE: `Ce type de fichier n’est pas accepté. Formats admis\u00A0: ${Object.keys(TYPES_FICHIER).join(", ")}.`,
  CONTENU_REFUSE:
    "Le contenu de ce fichier ne correspond pas à son extension, ou le fichier est abîmé ou protégé.",
} as const;

export interface FichierRecu {
  /** Nom donné par l'utilisateur, tel que reçu. */
  nom: string;
  contenu: Uint8Array;
  tailleMax: number;
}

/** Colonnes à enregistrer (`PieceJointe`, `FichierDocument`). */
export interface FichierEnregistre {
  nomStockage: string;
  nomOrigine: string;
  typeMime: MimeFichier;
  tailleOctets: number;
  /** SHA-256, en hexadécimal. */
  empreinte: string;
}

/**
 * Contrôle un fichier puis l'écrit sous un nom aléatoire. Lève `ErreurMetier` (champ
 * `fichier`) si la taille, l'extension ou le contenu est refusé ; rien n'est alors écrit.
 * Préférer `avecFichier`, qui efface le fichier si l'enregistrement en base échoue.
 */
export async function enregistrerFichier({
  nom,
  contenu,
  tailleMax,
}: FichierRecu): Promise<FichierEnregistre> {
  const refuser = (message: string) => new ErreurMetier(message, "fichier");
  if (contenu.byteLength === 0) throw refuser(MESSAGES_FICHIER.VIDE);
  if (contenu.byteLength > tailleMax) throw refuser(messageTropGros(tailleMax));

  // L'extension se lit sur le nom assaini : c'est elle que verra l'utilisateur.
  const nomOrigine = assainirNom(nom);
  const extension = extensionAdmise(nomOrigine);
  if (!extension) throw refuser(MESSAGES_FICHIER.TYPE_REFUSE);
  const octets = Buffer.from(contenu.buffer, contenu.byteOffset, contenu.byteLength);
  if (!contenuConforme(octets, extension)) throw refuser(MESSAGES_FICHIER.CONTENU_REFUSE);

  const nomStockage = randomBytes(16).toString("hex");
  await obtenirStockage().ecrire(nomStockage, octets);
  return {
    nomStockage,
    nomOrigine,
    typeMime: TYPES_FICHIER[extension].mime,
    tailleOctets: octets.byteLength,
    empreinte: createHash("sha256").update(octets).digest("hex"),
  };
}

/**
 * Efface un fichier. À appeler APRÈS la validation en base : une transaction annulée ne
 * rendrait pas le fichier. Ne lève pas : un fichier resté sur le disque sans ligne en base
 * n'est plus accessible, et l'échec est signalé en console. Renvoie `false` dans ce cas.
 */
export async function effacerFichier(nomStockage: string): Promise<boolean> {
  try {
    await obtenirStockage().supprimer(nomStockage);
    return true;
  } catch (erreur) {
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[stockage] fichier non effacé (${nomStockage}) : ${type}`);
    return false;
  }
}

/** Écrit le fichier, appelle `enregistrer`, et efface le fichier si celui-ci échoue. */
export async function avecFichier<T>(
  recu: FichierRecu,
  enregistrer: (fichier: FichierEnregistre) => Promise<T>,
): Promise<T> {
  const fichier = await enregistrerFichier(recu);
  try {
    return await enregistrer(fichier);
  } catch (erreur) {
    await effacerFichier(fichier.nomStockage);
    throw erreur;
  }
}
