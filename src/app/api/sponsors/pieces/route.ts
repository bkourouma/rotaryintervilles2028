// POST /api/sponsors/pieces?versementId= | ?contrepartieId=
// Justificatif d'un versement ou preuve d'une contrepartie, pour les seuls habilités
// « sponsoring ». Corps `multipart/form-data`, un fichier dans le champ « fichier ». Le
// parent est dans l'URL pour que les droits soient vérifiés avant la lecture du corps.
import { revalidatePath } from "next/cache";

import { lire } from "@/server/auth/action";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { exiger } from "@/server/projet/droits";
import {
  lireEnvoi,
  memeOrigine,
  MESSAGES_FICHIER,
  messageTropGros,
  ORIGINE_REFUSEE,
  refusEnvoi,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { MESSAGES_CONTREPARTIE } from "@/server/sponsors/contreparties";
import { peutGererSponsors } from "@/server/sponsors/droits";
import { MESSAGES_VERSEMENT } from "@/server/sponsors/engagements";
import { ajouterPiece, verifierAjout } from "@/server/sponsors/pieces";
import { parentPieceSchema, UN_SEUL_PARENT } from "@/server/sponsors/validation/pieces";

const STATUTS: Record<string, number> = {
  [MESSAGES_VERSEMENT.INTROUVABLE]: 404,
  [MESSAGES_CONTREPARTIE.INTROUVABLE]: 404,
  [MESSAGES_VERSEMENT.VALIDE]: 403,
  [MESSAGES_VERSEMENT.ANNULE]: 403,
  [messageTropGros(TAILLE_MAX_PIECE_JOINTE)]: 413,
  [MESSAGES_FICHIER.TYPE_REFUSE]: 415,
  [MESSAGES_FICHIER.CONTENU_REFUSE]: 415,
};

export async function POST(request: Request): Promise<Response> {
  if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
  try {
    const profil = await profilSponsoringConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);
    exiger(peutGererSponsors(profil));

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
      return refusEnvoi(STATUTS[erreur.message] ?? 400, erreur.message, erreur.champ);
    }
    // Ni message ni pile : ils peuvent reprendre les données saisies.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[sponsors] envoi d'une pièce : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}
