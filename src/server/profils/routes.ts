// Traitement des routes `/api/profils`. Aucun droit n'est défini ici.
import { revalidatePath } from "next/cache";

import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { profilConnecte } from "@/server/projet/profil";
import {
  lireEnvoi,
  memeOrigine,
  obtenirStockage,
  ORIGINE_REFUSEE,
  refusEnvoi,
} from "@/server/projet/stockage";

import { estPublic } from "./completude";
import { TAILLE_MAX_PHOTO, TAILLES_PHOTO, type TaillePhoto } from "./constantes";
import { peutModifierProfil, peutVoirAnnuaire } from "./droits";
import { COMPTE_INTROUVABLE } from "./lectures";
import { admettreEnvoi } from "./limite";
import { enregistrerPhoto } from "./photo";

export const TROP_D_ENVOIS =
  "Trop de photos ont été envoyées. Veuillez patienter quelques minutes avant de réessayer.";
// Même réponse dans tous les cas : rien ne distingue un profil non public d'un inconnu.
const INTROUVABLE = "Cette photo est introuvable.";
const introuvable = () => refusEnvoi(404, INTROUVABLE);

/**
 * 7 jours, sans `immutable` : un cache qui a déjà la photo la garde après le masquage du
 * profil, mais pas au-delà.
 */
export const CACHE_PUBLIC = "public, max-age=604800";
export const CACHE_PRIVE = "private, max-age=3600";

function refusDErreur(erreur: unknown): Response {
  if (erreur instanceof AccesRefuseError) return refusEnvoi(403, erreur.message);
  if (erreur instanceof ErreurMetier) {
    const statut = erreur.message === COMPTE_INTROUVABLE ? 404 : 400;
    return refusEnvoi(statut, erreur.message, erreur.champ);
  }
  // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
  const type = erreur instanceof Error ? erreur.name : typeof erreur;
  console.error(`[profils] erreur inattendue : ${type}`);
  return refusEnvoi(500, ERREUR_INATTENDUE);
}

/**
 * POST multipart, champ « fichier ». `?compteId=` désigne un autre compte (administrateur).
 * Origine, session, droit et débit sont vérifiés avant de lire le corps.
 */
export async function recevoirPhoto(request: Request): Promise<Response> {
  if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
  try {
    const profil = await profilConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);
    const compteId = new URL(request.url).searchParams.get("compteId") || profil.id;
    if (!peutModifierProfil(profil, compteId)) {
      return refusEnvoi(403, new AccesRefuseError().message);
    }
    if (!admettreEnvoi(profil.id)) return refusEnvoi(429, TROP_D_ENVOIS);
    const envoi = await lireEnvoi(request, TAILLE_MAX_PHOTO);
    if (!envoi.ok) return envoi.reponse;
    const { photoId } = await enregistrerPhoto(compteId, envoi.fichier.contenu, profil);
    revalidatePath("/admin", "layout");
    return Response.json(
      { ok: true, photoId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (erreur) {
    return refusDErreur(erreur);
  }
}

/** `?taille=`, 480 si absente ; `null` si elle n'est pas proposée. */
function tailleDemandee(request: Request): TaillePhoto | null {
  const demande = new URL(request.url).searchParams.get("taille") ?? "480";
  return TAILLES_PHOTO.find((taille) => String(taille) === demande) ?? null;
}

function chercherPhoto(photoId: string) {
  if (!/^[0-9a-f]{32}$/.test(photoId)) return null;
  return db.profilComite.findUnique({
    where: { photoId },
    include: { compte: { select: { actif: true } } },
  });
}

async function servir(nom: string | null, cache: string): Promise<Response> {
  const lu = nom ? await obtenirStockage().lire(nom) : null;
  if (!lu) return introuvable();
  // Petit fichier, lu en entier : aucun descripteur ne reste ouvert (requêtes HEAD).
  const contenu = await new Response(lu.flux).arrayBuffer();
  return new Response(contenu, {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(contenu.byteLength),
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

/** Sans session : UNIQUEMENT la photo d'un profil public. */
export async function servirPhotoPublique(
  request: Request,
  photoId: string,
): Promise<Response> {
  try {
    const taille = tailleDemandee(request);
    const profil = await chercherPhoto(photoId);
    if (!taille || !profil || !estPublic(profil, profil.compte.actif)) return introuvable();
    return await servir(profil[`photo${taille}`], CACHE_PUBLIC);
  } catch (erreur) {
    return refusDErreur(erreur);
  }
}

/** Annuaire : tout compte actif ; la photo d'un compte désactivé, pour qui peut la modifier. */
export async function servirPhotoAnnuaire(
  request: Request,
  photoId: string,
): Promise<Response> {
  try {
    const moi = await profilConnecte();
    if (!moi) return refusEnvoi(401, new AccesRefuseError().message);
    const taille = tailleDemandee(request);
    const profil = await chercherPhoto(photoId);
    const visible =
      profil &&
      peutVoirAnnuaire(moi) &&
      (profil.compte.actif || peutModifierProfil(moi, profil.compteId));
    if (!taille || !visible) return introuvable();
    return await servir(profil[`photo${taille}`], CACHE_PRIVE);
  } catch (erreur) {
    return refusDErreur(erreur);
  }
}
