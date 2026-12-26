// Modèle du fichier d’import : réservé aux comptes qui peuvent importer.
import { modeleImportCsv } from "@/components/admin/finances/budget/importation";
import { peutImporterBudget } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";

export async function GET(): Promise<Response> {
  const profil = await profilConnecte();
  if (!profil || !peutImporterBudget(profil)) {
    return new Response("Accès refusé.", {
      status: profil ? 403 : 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(modeleImportCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modele-budget.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
