// GET /api/sponsors/export[?etape=&format=&porteurId=&secteur=&relanceDue=&recherche=] :
// les entreprises au format CSV. Réservé aux comptes ayant accès au module.
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutExporterSponsors } from "@/server/sponsors/droits";
import { exporterEntreprises } from "@/server/sponsors/entreprises/export";
import { filtresExportSchema } from "@/server/sponsors/validation/entreprises";
import { echec, erreursZod, type Erreurs } from "@/server/types";

const SANS_CACHE = { "Cache-Control": "private, no-store" };

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: SANS_CACHE });
}

/** `HEAD` est refusé : sans cela, Next le servirait par `GET` et journaliserait un export. */
export function HEAD(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const profil = await profilSponsoringConnecte();
    if (!profil) return refus(401, echec(new AccesRefuseError().message).erreurs);
    if (!peutExporterSponsors(profil)) return refus(403, echec(DROITS_INSUFFISANTS).erreurs);

    const lus = filtresExportSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!lus.success) return refus(400, erreursZod(lus.error));
    const { contenu, lignes } = await exporterEntreprises(lus.data, profil);

    // Journalisé avant l'envoi : pas d'export sans trace. Aucun filtre saisi dans la trace.
    await journaliser({
      acteur: profil.id,
      action: "EXPORT_CSV",
      cible: "sponsors",
      details: `${lignes} ligne(s)`,
    });

    const jour = new Date().toISOString().slice(0, 10);
    return new Response(contenu, {
      headers: {
        ...SANS_CACHE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daloa2028-sponsors-${jour}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erreur) {
    // Ni message ni pile : ils peuvent reprendre les données.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    console.error(`[export-sponsors] erreur inattendue : ${type}`);
    return refus(500, echec(ERREUR_INATTENDUE).erreurs);
  }
}
