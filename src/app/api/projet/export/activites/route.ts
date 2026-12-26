// GET /api/projet/export/activites[?commission=&responsableId=&statut=&priorite=
// &echeanceDu=&echeanceAu=&enRetard=&etiquette=&texte=] : les activités visibles en CSV.
import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { DROITS_INSUFFISANTS, peutExporterActivites } from "@/server/projet/droits";
import { exporterActivites } from "@/server/projet/lectures/export";
import { profilConnecte } from "@/server/projet/profil";
import { filtresActivitesSchema } from "@/server/projet/validation/lectures";
import { echec, erreursZod, type Erreurs } from "@/server/types";

const SANS_CACHE = { "Cache-Control": "no-store" };

// Les valeurs saisies librement ne sont pas recopiées dans le journal.
const FILTRES_LIBRES = new Set(["etiquette", "texte"]);

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: SANS_CACHE });
}

function decrire(lignes: number, filtres: Record<string, unknown>): string {
  const appliques = Object.entries(filtres)
    .filter(([, valeur]) => valeur !== undefined && valeur !== false)
    .filter(([cle]) => cle !== "page" && cle !== "parPage")
    .map(([cle, valeur]) => (FILTRES_LIBRES.has(cle) ? cle : `${cle}=${String(valeur)}`));
  return `${lignes} ligne(s) ; filtres : ${appliques.join(", ") || "aucun"}`;
}

export async function GET(request: Request): Promise<Response> {
  try {
    return await exporter(request);
  } catch (erreur) {
    // Seul le nom de l'erreur part en console : ni message ni détail vers le client.
    console.error(
      "export activités : erreur inattendue",
      erreur instanceof Error ? erreur.name : "inconnue",
    );
    return refus(500, { _global: [ERREUR_INATTENDUE] });
  }
}

async function exporter(request: Request): Promise<Response> {
  const profil = await profilConnecte();
  if (!profil) return refus(401, echec(new AccesRefuseError().message).erreurs);
  if (!peutExporterActivites(profil)) return refus(403, echec(DROITS_INSUFFISANTS).erreurs);

  const lus = filtresActivitesSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!lus.success) return refus(400, erreursZod(lus.error));
  const { contenu, lignes } = await exporterActivites(profil, lus.data);

  // Journalisé avant l'envoi : pas d'export sans trace.
  await journaliser({
    acteur: profil.id,
    action: "EXPORT_CSV",
    cible: "activites",
    details: decrire(lignes, lus.data),
  });

  const jour = new Date().toISOString().slice(0, 10);
  return new Response(contenu, {
    headers: {
      ...SANS_CACHE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="daloa2028-activites-${jour}.csv"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
