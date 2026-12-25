// POST /api/projet/pieces-jointes?activiteId= | ?compteRenduId= | ?depenseId=
// Corps `multipart/form-data`, un fichier dans le champ « fichier ». Le parent est dans
// l'URL pour que les droits soient vérifiés avant la lecture du corps.
import { revalidatePath } from "next/cache";

import { lire } from "@/server/auth/action";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { ajouterPiece, PARENTS_INTROUVABLES, verifierAjout } from "@/server/projet/pieces-jointes";
import { profilConnecte } from "@/server/projet/profil";
import {
  lireEnvoi,
  memeOrigine,
  MESSAGES_FICHIER,
  messageTropGros,
  ORIGINE_REFUSEE,
  refusEnvoi,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage";
import { parentPieceSchema, UN_SEUL_PARENT } from "@/server/projet/validation/pieces-jointes";

function statutRefus({ message, champ }: ErreurMetier): number {
  if (PARENTS_INTROUVABLES.includes(message)) return 404;
  if (champ !== "fichier") return 400;
  if (message === messageTropGros(TAILLE_MAX_PIECE_JOINTE)) return 413;
  return message === MESSAGES_FICHIER.VIDE ? 400 : 415;
}

export async function POST(request: Request): Promise<Response> {
  if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
  try {
    const profil = await profilConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);

    const parametres = new URL(request.url).searchParams;
    // Un paramètre répété désignerait deux parents.
    if (new Set(parametres.keys()).size !== parametres.size) {
      return refusEnvoi(400, UN_SEUL_PARENT);
    }
    const parent = lire(parentPieceSchema, Object.fromEntries(parametres));
    if (!parent.ok) {
      return Response.json(parent, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    await verifierAjout(profil.id, parent.valeur);

    const envoi = await lireEnvoi(request, TAILLE_MAX_PIECE_JOINTE);
    if (!envoi.ok) return envoi.reponse;
    const { id } = await ajouterPiece(profil.id, parent.valeur, envoi.fichier);

    revalidatePath("/admin", "layout");
    return Response.json(
      { ok: true, id },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (erreur) {
    if (erreur instanceof AccesRefuseError) return refusEnvoi(403, erreur.message);
    if (erreur instanceof ErreurMetier) {
      return refusEnvoi(statutRefus(erreur), erreur.message, erreur.champ);
    }
    // Ni message ni pile : ils peuvent reprendre les données saisies.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[pieces-jointes] envoi : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}
