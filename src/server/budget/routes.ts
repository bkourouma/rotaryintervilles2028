// Ce que les deux routes d'export partagent : session, droit, journal, en-têtes, erreurs.
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { echec, type Erreurs } from "@/server/types";

import { profilSponsoringConnecte, type ProfilSponsoring } from "./action";
import { peutExporterRapports } from "./droits";

const EN_TETES = { "Cache-Control": "private, no-store" };

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: EN_TETES });
}

/** `HEAD` est refusé : sans cela, Next le servirait par `GET` et journaliserait un export. */
export function refuserHead(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}

export async function repondreExport(
  /** Nom du fichier, sans extension, et cible du journal. */
  produire: (profil: ProfilSponsoring) => Promise<{
    contenu: string;
    lignes: number;
    nom: string;
    cible: string;
  }>,
): Promise<Response> {
  try {
    const profil = await profilSponsoringConnecte();
    if (!profil) return refus(401, echec(new AccesRefuseError().message).erreurs);
    if (!peutExporterRapports(profil)) return refus(403, echec(DROITS_INSUFFISANTS).erreurs);
    const { contenu, lignes, nom, cible } = await produire(profil);
    // Journalisé avant l'envoi : pas d'export sans trace.
    await journaliser({
      acteur: profil.id,
      action: "EXPORT_CSV",
      cible,
      details: `${lignes} ligne(s)`,
    });
    return new Response(contenu, {
      headers: {
        ...EN_TETES,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nom}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) return refus(404, echec(erreur.message).erreurs);
    // Ni message ni pile : ils peuvent reprendre les données.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[export-budget] erreur inattendue : ${type}`);
    return refus(500, echec(ERREUR_INATTENDUE).erreurs);
  }
}
