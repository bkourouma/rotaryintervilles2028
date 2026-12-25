import { exporterClubs, exporterParticipants, type Export } from "@/server/admin/export";
import { filtresClubsSchema, filtresDossiersSchema } from "@/server/admin/schemas";
import { requireAdmin } from "@/server/auth/garde";
import { AccesRefuseError } from "@/server/erreurs";
import { journaliser } from "@/server/journal";
import { echec, erreursZod, type Erreurs } from "@/server/types";

const SANS_CACHE = { "Cache-Control": "no-store" };

function refus(status: number, erreurs: Erreurs): Response {
  return Response.json({ ok: false, erreurs }, { status, headers: SANS_CACHE });
}

// Les valeurs saisies librement ne sont pas recopiées dans le journal.
const FILTRES_LIBRES = new Set(["club", "recherche"]);

function decrire(lignes: number, filtres: Record<string, unknown>): string {
  const appliques = Object.entries(filtres)
    .filter(([cle, valeur]) => valeur !== undefined && cle !== "page" && cle !== "parPage")
    .map(([cle, valeur]) => (FILTRES_LIBRES.has(cle) ? cle : `${cle}=${String(valeur)}`));
  return `${lignes} ligne(s) ; filtres : ${appliques.join(", ") || "aucun"}`;
}

export async function GET(request: Request): Promise<Response> {
  let acteur: string;
  try {
    ({ acteur } = await requireAdmin());
  } catch (erreur) {
    if (!(erreur instanceof AccesRefuseError)) throw erreur;
    return refus(401, echec(erreur.message).erreurs);
  }

  const { type, ...parametres } = Object.fromEntries(new URL(request.url).searchParams);
  if (type !== "participants" && type !== "clubs") {
    return refus(400, { type: ["Choisissez « participants » ou « clubs »."] });
  }

  let resultat: Export;
  let filtres: Record<string, unknown>;
  if (type === "participants") {
    const lus = filtresDossiersSchema.safeParse(parametres);
    if (!lus.success) return refus(400, erreursZod(lus.error));
    filtres = lus.data;
    resultat = await exporterParticipants(lus.data);
  } else {
    const lus = filtresClubsSchema.safeParse(parametres);
    if (!lus.success) return refus(400, erreursZod(lus.error));
    filtres = lus.data;
    resultat = await exporterClubs(lus.data);
  }

  // Journalisé avant l'envoi : pas d'export sans trace.
  await journaliser({
    acteur,
    action: "EXPORT_CSV",
    cible: type,
    details: decrire(resultat.lignes, filtres),
  });

  const jour = new Date().toISOString().slice(0, 10);
  return new Response(resultat.contenu, {
    headers: {
      ...SANS_CACHE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="daloa2028-${type}-${jour}.csv"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
