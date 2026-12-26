// GET /api/projet/export/budget[?commission=<id>] : le budget au format CSV.
import { journaliser } from "@/server/journal";
import { exporterBudget } from "@/server/projet/budget/export";
import { DROITS_INSUFFISANTS, peutExporterBudget } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";
import { exportBudgetSchema } from "@/server/projet/validation/budget";
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { echec, erreursZod, type Erreurs } from "@/server/types";

const SANS_CACHE = { "Cache-Control": "no-store" };

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: SANS_CACHE });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const profil = await profilConnecte();
    if (!profil) return refus(401, echec(new AccesRefuseError().message).erreurs);
    if (!peutExporterBudget(profil)) return refus(403, echec(DROITS_INSUFFISANTS).erreurs);

    const lus = exportBudgetSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!lus.success) return refus(400, erreursZod(lus.error));
    const { commission } = lus.data;
    const { contenu, lignes } = await exporterBudget(profil, commission);

    // Journalisé avant l'envoi : pas d'export sans trace.
    await journaliser({
      acteur: profil.id,
      action: "EXPORT_CSV",
      cible: "budget",
      details: `${lignes} ligne(s) ; commission : ${commission ?? "toutes"}`,
    });

    const jour = new Date().toISOString().slice(0, 10);
    return new Response(contenu, {
      headers: {
        ...SANS_CACHE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daloa2028-budget-${jour}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erreur) {
    // Ni message ni pile : ils peuvent reprendre les données.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[export-budget] erreur inattendue : ${type}`);
    return refus(500, echec(ERREUR_INATTENDUE).erreurs);
  }
}
