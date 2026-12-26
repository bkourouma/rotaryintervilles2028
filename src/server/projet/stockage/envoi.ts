// Réception d'un fichier par une route POST. Les actions serveur sont limitées à 1 Mo :
// les fichiers passent par `multipart/form-data`, un seul par envoi, champ « fichier ».
import type { Erreurs } from "@/server/types";

import { messageTropGros } from "./types";

const CHAMP_FICHIER = "fichier";
/** Place laissée aux autres champs et aux séparateurs du formulaire. */
const MARGE_FORMULAIRE = 64 * 1024;

const FORMULAIRE_INVALIDE = "Cet envoi n’est pas valide. Actualisez la page, puis réessayez.";
const FICHIER_ABSENT = "Choisissez un fichier.";
export const ORIGINE_REFUSEE = "Cet envoi ne vient pas du site.";

/** Réponse d'échec, de la même forme que celle des actions. */
export function refusEnvoi(statut: number, message: string, champ = "_global"): Response {
  const erreurs: Erreurs = { [champ]: [message] };
  return Response.json(
    { ok: false, erreurs },
    { status: statut, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Vrai si la requête vient d'une page du site. À appeler en premier dans toute route POST
 * du comité : contrairement aux actions serveur, Next ne vérifie pas l'origine des routes.
 * S'ajoute au cookie de session, déjà SameSite=Strict (qui, lui, laisse passer un
 * sous-domaine voisin).
 */
export function memeOrigine(request: Request): boolean {
  const provenance = request.headers.get("sec-fetch-site");
  if (provenance !== null && provenance !== "same-origin") return false;
  const origine = request.headers.get("origin");
  // Derrière un proxy, l'hôte public est dans `x-forwarded-host`.
  const hote =
    request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host");
  if (!origine || !hote) return false;
  try {
    return new URL(origine).host === hote.toLowerCase();
  } catch {
    return false;
  }
}

export type Envoi =
  | { ok: true; fichier: { nom: string; contenu: Uint8Array }; champs: FormData }
  | { ok: false; reponse: Response };

/**
 * Lit un formulaire portant un fichier, sans jamais garder en mémoire plus que la limite :
 * refus immédiat si la taille annoncée est trop grande, sinon interruption dès que le corps
 * la dépasse. `champs` contient les autres champs (`get`, `getAll`), à valider avec zod.
 *
 * Appeler APRÈS `memeOrigine`, la session et les droits. Le type et le contenu du fichier
 * sont contrôlés ensuite, par `avecFichier`.
 */
export async function lireEnvoi(request: Request, tailleMax: number): Promise<Envoi> {
  const refuser = (statut: number, message: string, champ?: string): Envoi => ({
    ok: false,
    reponse: refusEnvoi(statut, message, champ),
  });
  const tropGros = () => refuser(413, messageTropGros(tailleMax), CHAMP_FICHIER);

  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type) || !request.body) {
    return refuser(400, FORMULAIRE_INVALIDE);
  }
  const maximum = tailleMax + MARGE_FORMULAIRE;
  // Indicatif : un client peut l'omettre ou mentir, d'où le comptage qui suit.
  if (Number(request.headers.get("content-length") ?? 0) > maximum) return tropGros();

  let recus = 0;
  let depasse = false;
  const borne = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(morceau, controleur) {
        recus += morceau.byteLength;
        if (recus > maximum) {
          depasse = true;
          controleur.error(new Error("corps trop grand"));
        } else {
          controleur.enqueue(morceau);
        }
      },
    }),
  );

  let champs: FormData;
  try {
    champs = await new Response(borne, { headers: { "content-type": type } }).formData();
  } catch {
    return depasse ? tropGros() : refuser(400, FORMULAIRE_INVALIDE);
  }

  const fichiers = [...champs.values()].filter((valeur) => typeof valeur !== "string");
  const fichier = champs.get(CHAMP_FICHIER);
  // Un champ de fichier laissé vide arrive comme un fichier sans nom ni contenu.
  if (fichier === null || typeof fichier === "string" || (!fichier.name && !fichier.size)) {
    return refuser(400, FICHIER_ABSENT, CHAMP_FICHIER);
  }
  if (fichiers.length > 1) return refuser(400, "Envoyez un seul fichier à la fois.", CHAMP_FICHIER);
  if (fichier.size > tailleMax) return tropGros();
  champs.delete(CHAMP_FICHIER);
  return {
    ok: true,
    fichier: { nom: fichier.name, contenu: new Uint8Array(await fichier.arrayBuffer()) },
    champs,
  };
}
