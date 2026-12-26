// Traitement du logo d'un sponsor. Le fichier reçu n'est jamais enregistré ni servi : il est
// décodé une seule fois, puis réencodé en WebP à plusieurs tailles. Métadonnées (position
// GPS, auteur, vignette), données ajoutées après l'image et contenu déguisé disparaissent.
import sharp, { type SharpOptions } from "sharp";

import { ErreurMetier } from "@/server/inscriptions/executer";
import { assainirNom, extensionAdmise, messageTropGros } from "@/server/projet/stockage";
import { contenuConforme } from "@/server/projet/stockage/signature";

import { EXTENSIONS_LOGO, TAILLE_MAX_LOGO, type ExtensionLogo } from "./validation/affichage";

/**
 * Côté du carré, en pixels, dans lequel tient chaque déclinaison, de la plus petite à la
 * plus grande. Le nom est enregistré en base (`DeclinaisonLogo.taille`) et sert d'adresse.
 */
export const TAILLES_LOGO = [
  { taille: "petite", cote: 240 },
  { taille: "moyenne", cote: 480 },
  { taille: "grande", cote: 960 },
] as const;
const COTE_MAX = TAILLES_LOGO[2].cote;

/** Un fichier de quelques Ko peut annoncer une image de plusieurs Go une fois décodée. */
export const PIXELS_MAX = 30_000_000;
const DELAI_MAX_SECONDES = 15;

export const MESSAGES_LOGO = {
  VIDE: "Ce fichier est vide.",
  TROP_GROS: messageTropGros(TAILLE_MAX_LOGO),
  TYPE_REFUSE: "Ce type de fichier n’est pas accepté. Formats admis\u00A0: JPEG, PNG ou WebP.",
  CONTENU_REFUSE:
    "Cette image est abîmée, ou son contenu ne correspond pas à son extension.",
  TROP_DE_PIXELS: `Cette image est trop grande. Réduisez-la à moins de ${PIXELS_MAX / 1_000_000} millions de pixels.`,
} as const;

const FORMAT_ATTENDU: Record<ExtensionLogo, string> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
};

const OPTIONS: SharpOptions = {
  // Refuse aussi une image tronquée : réglage conseillé pour une source non sûre.
  failOn: "warning",
  limitInputPixels: PIXELS_MAX,
  // Applique l'orientation EXIF, qui disparaît avec les métadonnées.
  autoOrient: true,
  // Première image seulement d'un WebP animé.
  pages: 1,
};

const boite = (cote: number) =>
  ({ width: cote, height: cote, fit: "inside", withoutEnlargement: true }) as const;

export interface ImageDeclinee {
  taille: string;
  contenu: Buffer;
  largeur: number;
  hauteur: number;
}

function lireExtension(nom: string): ExtensionLogo {
  const extension = extensionAdmise(assainirNom(nom));
  const admise = EXTENSIONS_LOGO.find((e) => e === extension);
  if (!admise) throw new ErreurMetier(MESSAGES_LOGO.TYPE_REFUSE, "fichier");
  return admise;
}

// Logo très clair sur fond transparent : il disparaîtrait sur la plaque blanche du site
// public. Critère volontairement étroit, qui ne sert qu'à avertir :
// - une vraie transparence : assez de pixels non opaques (un fond blanc opaque n'est pas
//   signalé) ;
// - la quasi-totalité des pixels visibles, une fois posés sur blanc, ont leurs TROIS
//   composantes proches de 255. Un jaune vif, de faible contraste mais coloré, ne l'est pas.
const ALPHA_OPAQUE = 250;
const PART_TRANSPARENTE_MIN = 0.05;
/** En dessous, le pixel est tenu pour invisible et ne compte pas. */
const ALPHA_VISIBLE = 32;
const COMPOSANTE_CLAIRE = 225;
const PART_CLAIRE_MIN = 0.98;

/** `undefined` si la mesure échoue : elle ne fait jamais refuser un fichier. */
async function mesurerTresClair(
  data: Buffer,
  raw: { width: number; height: number; channels: 1 | 2 | 3 | 4 },
): Promise<boolean | undefined> {
  try {
    const pixels = await sharp(data, { raw })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer();
    let nonOpaques = 0;
    let visibles = 0;
    let clairs = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (alpha < ALPHA_OPAQUE) nonOpaques += 1;
      if (alpha < ALPHA_VISIBLE) continue;
      visibles += 1;
      const surBlanc = (c: number) => 255 - ((255 - c) * alpha) / 255;
      const plusSombre = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (surBlanc(plusSombre) >= COMPOSANTE_CLAIRE) clairs += 1;
    }
    return (
      nonOpaques >= (pixels.length / 4) * PART_TRANSPARENTE_MIN &&
      clairs >= visibles * PART_CLAIRE_MIN
    );
  } catch {
    return undefined;
  }
}

/** Pixels de l'image, dans un carré de `COTE_MAX`. Seul décodage du fichier reçu. */
async function decoder(octets: Buffer, format: string) {
  try {
    const image = sharp(octets, OPTIONS).timeout({ seconds: DELAI_MAX_SECONDES });
    if ((await image.metadata()).format === format) {
      return await image.resize(boite(COTE_MAX)).raw().toBuffer({ resolveWithObject: true });
    }
  } catch (erreur) {
    // Le message de la bibliothèque n'est ni montré ni journalisé.
    if (erreur instanceof Error && /pixel limit/i.test(erreur.message)) {
      throw new ErreurMetier(MESSAGES_LOGO.TROP_DE_PIXELS, "fichier");
    }
  }
  throw new ErreurMetier(MESSAGES_LOGO.CONTENU_REFUSE, "fichier");
}

export interface LogoTraite {
  declinaisons: ImageDeclinee[];
  /** Invisible sur fond blanc ; absent : non mesuré. */
  tresClair?: boolean;
}

/**
 * Contrôle un logo reçu et le décline en WebP, transparence conservée, sans jamais
 * l'agrandir : une petite image n'a qu'une ou deux déclinaisons. Lève `ErreurMetier` (champ
 * `fichier`) si la taille, l'extension, la signature ou le décodage est refusé.
 * La clarté est mesurée sur le même décodage.
 */
export async function traiterLogo(recu: {
  nom: string;
  contenu: Uint8Array;
}): Promise<LogoTraite> {
  const { nom, contenu } = recu;
  if (contenu.byteLength === 0) throw new ErreurMetier(MESSAGES_LOGO.VIDE, "fichier");
  if (contenu.byteLength > TAILLE_MAX_LOGO) {
    throw new ErreurMetier(MESSAGES_LOGO.TROP_GROS, "fichier");
  }
  const extension = lireExtension(nom);
  const octets = Buffer.from(contenu.buffer, contenu.byteOffset, contenu.byteLength);
  // Avant sharp, qui saurait ouvrir un SVG, un GIF ou un TIFF.
  if (!contenuConforme(octets, extension)) {
    throw new ErreurMetier(MESSAGES_LOGO.CONTENU_REFUSE, "fichier");
  }

  const { data, info } = await decoder(octets, FORMAT_ATTENDU[extension]);
  const { width, height, channels } = info;
  const declinaisons: ImageDeclinee[] = [];
  for (const [i, { taille, cote }] of TAILLES_LOGO.entries()) {
    // La taille précédente contient déjà l'image entière.
    if (i > 0 && Math.max(width, height) <= TAILLES_LOGO[i - 1].cote) break;
    const image = await sharp(data, { raw: { width, height, channels } })
      .resize(boite(cote))
      .webp({ quality: 90, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    declinaisons.push({
      taille,
      contenu: image.data,
      largeur: image.info.width,
      hauteur: image.info.height,
    });
  }
  return {
    declinaisons,
    tresClair: await mesurerTresClair(data, { width, height, channels }),
  };
}
