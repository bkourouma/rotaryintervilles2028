// Export de la sélection : les filtres mémorisés sont relus ici, puis passés sur place à la route
// du contrat (seule à contrôler et à journaliser). Aucun terme de recherche dans l’adresse.
import { GET as exporter } from "@/app/api/sponsors/export/route";
import { filtresMemorises } from "@/components/admin/sponsors/entreprises/memorisation";
import { compteConnecte } from "@/server/auth/garde";
import { profilSponsoringConnecte } from "@/server/sponsors/action";
import { peutExporterSponsors } from "@/server/sponsors/droits";

const refus = (status: number) =>
  new Response("Accès refusé.", { status, headers: { "Cache-Control": "no-store" } });

/** `HEAD` est refusé : Next le servirait par `GET` et journaliserait un export. */
export function HEAD(): Response {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}

export async function GET(request: Request): Promise<Response> {
  const compte = await compteConnecte();
  if (!compte) return refus(401);
  const profil = await profilSponsoringConnecte();
  if (!profil || !peutExporterSponsors(profil)) return refus(403);

  const { relanceDue, ...filtres } = await filtresMemorises(compte.acteur);
  const parametres = new URLSearchParams(filtres);
  if (relanceDue) parametres.set("relanceDue", "true");
  // Requête construite pour la fonction : elle ne part jamais sur le réseau.
  return exporter(new Request(new URL(`/api/sponsors/export?${parametres}`, request.url)));
}
