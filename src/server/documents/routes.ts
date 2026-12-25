// Traitement des routes `/api/documents`. Aucun droit n'est défini ici.
import { revalidatePath } from "next/cache";

import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { profilConnecte, type Profil } from "@/server/projet/profil";
import {
  lireEnvoi,
  memeOrigine,
  ORIGINE_REFUSEE,
  refusEnvoi,
  reponseTelechargement,
  TAILLE_MAX_DOCUMENT,
} from "@/server/projet/stockage";
import { erreursZod } from "@/server/types";

import { CHAMPS_DROITS_DOCUMENT, peutVoirDocument } from "./droits";
import { consigner, MESSAGES_DOCUMENT } from "./services/commun";
import {
  ajouterVersion,
  deposerDocument,
  verifierNouvelleVersion,
  type FichierEnvoye,
} from "./services/depot";
import { depotDocumentSchema, nouvelleVersionSchema } from "./validation/documents";

const SANS_CACHE = { "Cache-Control": "no-store" };
// La même réponse que pour un fichier absent du disque : rien ne distingue les cas.
const INTROUVABLE = "Ce fichier est introuvable.";

function refusDErreur(erreur: unknown): Response {
  if (erreur instanceof AccesRefuseError) return refusEnvoi(403, erreur.message);
  if (erreur instanceof ErreurMetier) {
    const absent = erreur.message === MESSAGES_DOCUMENT.INTROUVABLE;
    return refusEnvoi(absent ? 404 : 400, erreur.message, erreur.champ);
  }
  // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
  const type = erreur instanceof Error ? erreur.name : typeof erreur;
  console.error(`[documents] erreur inattendue : ${type}`);
  return refusEnvoi(500, ERREUR_INATTENDUE);
}

/** Origine, puis session, puis `traitement` : le corps n'est lu qu'après. */
async function routeEnvoi(
  request: Request,
  traitement: (profil: Profil) => Promise<Response>,
): Promise<Response> {
  if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
  try {
    const profil = await profilConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);
    return await traitement(profil);
  } catch (erreur) {
    return refusDErreur(erreur);
  }
}

function succes(resultat: { id: string; numero: number }): Response {
  revalidatePath("/admin", "layout");
  return Response.json({ ok: true, ...resultat }, { status: 201, headers: SANS_CACHE });
}

const invalide = (erreur: Parameters<typeof erreursZod>[0]) =>
  Response.json({ ok: false, erreurs: erreursZod(erreur) }, { status: 400, headers: SANS_CACHE });

const textes = (champs: FormData, nom: string) =>
  champs.getAll(nom).filter((valeur) => typeof valeur === "string" && valeur.trim() !== "");

export function recevoirDocument(request: Request): Promise<Response> {
  return routeEnvoi(request, async (profil) => {
    const envoi = await lireEnvoi(request, TAILLE_MAX_DOCUMENT);
    if (!envoi.ok) return envoi.reponse;
    const { champs } = envoi;
    const lu = depotDocumentSchema.safeParse({
      ...Object.fromEntries(champs),
      etiquettes: textes(champs, "etiquettes"),
      acces: textes(champs, "acces"),
    });
    if (!lu.success) return invalide(lu.error);
    const fichier: FichierEnvoye = envoi.fichier;
    return succes(await deposerDocument(profil, lu.data, fichier));
  });
}

export function recevoirVersion(request: Request, documentId: string): Promise<Response> {
  return routeEnvoi(request, async (profil) => {
    await verifierNouvelleVersion(profil, documentId);
    const envoi = await lireEnvoi(request, TAILLE_MAX_DOCUMENT);
    if (!envoi.ok) return envoi.reponse;
    const lu = nouvelleVersionSchema.safeParse(Object.fromEntries(envoi.champs));
    if (!lu.success) return invalide(lu.error);
    return succes(await ajouterVersion(profil, documentId, envoi.fichier, lu.data.note));
  });
}

/** Version courante, ou celle de `?version=`. */
export async function telecharger(request: Request, documentId: string): Promise<Response> {
  try {
    const profil = await profilConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);

    const demande = new URL(request.url).searchParams.get("version");
    if (demande !== null && !/^[1-9]\d{0,8}$/.test(demande)) {
      return refusEnvoi(404, INTROUVABLE);
    }
    const document = await db.document.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        titre: true,
        ...CHAMPS_DROITS_DOCUMENT,
        versions: {
          where: demande === null ? {} : { numero: Number(demande) },
          orderBy: { numero: "desc" },
          take: 1,
          select: { numero: true, fichier: true },
        },
      },
    });
    const version = document?.versions[0];
    if (!document || !version || !peutVoirDocument(profil, document)) {
      return refusEnvoi(404, INTROUVABLE);
    }
    const reponse = await reponseTelechargement(version.fichier);
    if (!reponse.ok) return reponse;
    // Journalisé avant l'envoi : pas de téléchargement sans trace.
    try {
      await consigner(db, document, "TELECHARGEMENT", profil.id, `Version ${version.numero}`);
    } catch (erreur) {
      await reponse.body?.cancel();
      throw erreur;
    }
    return reponse;
  } catch (erreur) {
    return refusDErreur(erreur);
  }
}
