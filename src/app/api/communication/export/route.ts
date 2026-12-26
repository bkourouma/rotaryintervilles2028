// GET /api/communication/export?campagneId=<id> : résultats d'une campagne en CSV.
import { exporterResultats } from "@/server/communication/campagnes/export";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { peutExporterCampagne, peutVoirCampagne } from "@/server/communication/droits";
import { campagneIdSchema } from "@/server/communication/validation/campagnes";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";
import { echec, type Erreurs } from "@/server/types";

const SANS_CACHE = { "Cache-Control": "no-store" };

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: SANS_CACHE });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const profil = await profilConnecte();
    if (!profil) return refus(401, echec(new AccesRefuseError().message).erreurs);

    const lu = campagneIdSchema.safeParse(new URL(request.url).searchParams.get("campagneId"));
    const campagne = lu.success ? await db.campagne.findUnique({ where: { id: lu.data } }) : null;
    // Même réponse pour une campagne absente ou invisible.
    if (!campagne || !peutVoirCampagne(profil, campagne)) {
      return refus(404, echec(MESSAGES_CAMPAGNE.INTROUVABLE).erreurs);
    }
    if (!peutExporterCampagne(profil, campagne)) {
      return refus(403, echec(DROITS_INSUFFISANTS).erreurs);
    }
    const { contenu, lignes } = await exporterResultats(campagne.id);

    // Journalisé avant l'envoi : pas d'export sans trace.
    await journaliser({
      acteur: profil.id,
      action: "EXPORT_CSV",
      cible: campagne.id,
      details: `${lignes} ligne(s)`,
    });

    const jour = new Date().toISOString().slice(0, 10);
    return new Response(contenu, {
      headers: {
        ...SANS_CACHE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daloa2028-campagne-${jour}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erreur) {
    // Ni message ni pile : ils peuvent reprendre les données.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[export campagne] erreur inattendue : ${type}`);
    return refus(500, echec(ERREUR_INATTENDUE).erreurs);
  }
}
