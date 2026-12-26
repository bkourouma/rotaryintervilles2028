// Réponses des deux routes qui servent un logo. Aucun droit n'est vérifié ici.
import { obtenirStockage, refusEnvoi } from "@/server/projet/stockage";

/** Une seule réponse, quel que soit le motif : elle ne révèle pas qu'un logo existe. */
export function logoIntrouvable(): Response {
  return refusEnvoi(404, "Ce logo est introuvable.");
}

/** Déclaré par chaque route pour que Next ne serve pas HEAD avec GET, fichier ouvert. */
export function headRefuse(): Response {
  return new Response(null, {
    status: 405,
    headers: { Allow: "GET", "Cache-Control": "no-store" },
  });
}

export async function reponseLogo(nomStockage: string, cache: string): Promise<Response> {
  const lu = await obtenirStockage().lire(nomStockage);
  if (!lu) {
    console.error("[sponsors] logo absent du disque");
    return logoIntrouvable();
  }
  return new Response(lu.flux, {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(lu.taille),
      "Content-Disposition": "inline",
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
