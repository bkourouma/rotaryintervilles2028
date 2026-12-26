// Traitement d'une photo de profil. L'original n'est jamais conservé : seules les
// déclinaisons WebP sortent d'ici, sans aucune métadonnée (EXIF, GPS, XMP, IPTC, profil
// colorimétrique) — `sharp` les retire tant qu'aucun `keep…` ni `with…` n'est demandé.
import sharp from "sharp";

import { ErreurMetier } from "@/server/inscriptions/executer";
import { contenuConforme } from "@/server/projet/stockage/signature";

import { TAILLES_PHOTO, type TaillePhoto } from "./constantes";

/** Contre les images-bombes ; laisse passer les photos de 48 à 50 mégapixels. */
export const PIXELS_MAX = 60_000_000;

export const MESSAGES_IMAGE = {
  TYPE_REFUSE: "Choisissez une image JPEG, PNG ou WebP.",
  ILLISIBLE: "Cette image est abîmée ou trop grande. Choisissez-en une autre.",
} as const;

export type Declinaisons = Record<TaillePhoto, Buffer>;

/** Orientation corrigée, recadrage carré centré, WebP. */
export async function traiterPhoto(contenu: Uint8Array): Promise<Declinaisons> {
  const octets = Buffer.from(contenu.buffer, contenu.byteOffset, contenu.byteLength);
  // Par signature, AVANT de confier le fichier à la bibliothèque d'image.
  if (!(["jpg", "png", "webp"] as const).some((type) => contenuConforme(octets, type))) {
    throw new ErreurMetier(MESSAGES_IMAGE.TYPE_REFUSE, "fichier");
  }
  try {
    const source = sharp(octets, { limitInputPixels: PIXELS_MAX, autoOrient: true });
    const sorties: Partial<Declinaisons> = {};
    // L'une après l'autre : moins de mémoire.
    for (const taille of TAILLES_PHOTO) {
      sorties[taille] = await source
        .clone()
        .resize(taille, taille, { fit: "cover", position: "centre" })
        .webp({ quality: 82 })
        .toBuffer();
    }
    return sorties as Declinaisons;
  } catch {
    throw new ErreurMetier(MESSAGES_IMAGE.ILLISIBLE, "fichier");
  }
}
