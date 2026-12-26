// Logo d'une entreprise, à toute étape, pour les seuls habilités « sponsoring ».
//   GET  [?taille=] : l'image.
//   POST (multipart, champ « fichier ») : ajoute ou remplace le logo.
// Le retrait est une action serveur : `retirerLogoSponsor`.
import { revalidatePath } from "next/cache";

import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { lireEnvoi, memeOrigine, ORIGINE_REFUSEE, refusEnvoi } from "@/server/projet/stockage";
import { profilSponsoringConnecte, type ProfilSponsoring } from "@/server/sponsors/action";
import { MESSAGES_LOGO } from "@/server/sponsors/image";
import {
  enregistrerLogo,
  ENTREPRISE_INTROUVABLE,
  fichierPrive,
  verifierEnvoi,
} from "@/server/sponsors/logo";
import { headRefuse, logoIntrouvable, reponseLogo } from "@/server/sponsors/logo/reponse";
import { TAILLE_MAX_LOGO } from "@/server/sponsors/validation/affichage";

type Contexte = { params: Promise<{ id: string }> };

const STATUTS: Record<string, number> = {
  [ENTREPRISE_INTROUVABLE]: 404,
  [MESSAGES_LOGO.TROP_GROS]: 413,
  [MESSAGES_LOGO.TROP_DE_PIXELS]: 413,
  [MESSAGES_LOGO.TYPE_REFUSE]: 415,
  [MESSAGES_LOGO.CONTENU_REFUSE]: 415,
};

/** Session, puis `traitement`, qui vérifie l'habilitation avant toute lecture. */
async function avecSession(
  traitement: (profil: ProfilSponsoring) => Promise<Response>,
): Promise<Response> {
  try {
    const profil = await profilSponsoringConnecte();
    if (!profil) return refusEnvoi(401, new AccesRefuseError().message);
    return await traitement(profil);
  } catch (erreur) {
    if (erreur instanceof AccesRefuseError) return refusEnvoi(403, erreur.message);
    if (erreur instanceof ErreurMetier) {
      return refusEnvoi(STATUTS[erreur.message] ?? 400, erreur.message, erreur.champ);
    }
    // Ni message ni pile : ils peuvent reprendre les données saisies.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[sponsors] logo : erreur inattendue : ${type}`);
    return refusEnvoi(500, ERREUR_INATTENDUE);
  }
}

export function HEAD(): Response {
  return headRefuse();
}

export function GET(request: Request, { params }: Contexte): Promise<Response> {
  return avecSession(async (profil) => {
    const taille = new URL(request.url).searchParams.get("taille");
    const nomStockage = await fichierPrive(profil, (await params).id, taille);
    return nomStockage ? reponseLogo(nomStockage, "private, no-store") : logoIntrouvable();
  });
}

export async function POST(request: Request, { params }: Contexte): Promise<Response> {
  if (!memeOrigine(request)) return refusEnvoi(403, ORIGINE_REFUSEE);
  return avecSession(async (profil) => {
    const { id } = await params;
    await verifierEnvoi(profil, id);
    const envoi = await lireEnvoi(request, TAILLE_MAX_LOGO);
    if (!envoi.ok) return envoi.reponse;
    const resultat = await enregistrerLogo(profil, id, envoi.fichier);

    revalidatePath("/admin", "layout");
    return Response.json(
      { ok: true, ...resultat },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  });
}
