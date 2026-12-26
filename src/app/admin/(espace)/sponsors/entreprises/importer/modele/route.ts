// Modèle du fichier d’import : l’en-tête seul, réservé aux comptes qui peuvent importer.
import { composerCsv } from "@/server/admin/csv";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutImporterSponsors } from "@/server/sponsors/droits";
import { COLONNES_IMPORT } from "@/server/sponsors/entreprises/import";

export async function GET(): Promise<Response> {
  const profil = await profilSponsoringConnecte();
  if (!profil || !peutImporterSponsors(profil)) {
    return new Response("Accès refusé.", {
      status: profil ? 403 : 401,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(composerCsv([...COLONNES_IMPORT], []), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modele-entreprises.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
