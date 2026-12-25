// Réponse de téléchargement d'un fichier privé.
import { refusEnvoi } from "./envoi";
import { obtenirStockage } from "./index";
import { assainirNom } from "./nom";
import { estMimeAdmis } from "./types";

/** `filename` en ASCII pour les vieux navigateurs, `filename*` (RFC 5987) pour les autres. */
function disposition(nomOrigine: string): string {
  const nom = assainirNom(nomOrigine);
  const ascii = nom
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7e]|["\\%;]/g, "_");
  const encode = encodeURIComponent(nom).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encode}`;
}

/**
 * Réponse 200 avec le fichier en flux, ou 404 s'il manque sur le disque. La session et les
 * droits doivent avoir été vérifiés juste avant. Toujours en pièce jointe : aucun fichier
 * déposé ne s'affiche ni ne s'exécute dans une page du site, et aucun cache ne le garde.
 */
export async function reponseTelechargement(fichier: {
  nomStockage: string;
  nomOrigine: string;
  typeMime: string;
}): Promise<Response> {
  const lu = await obtenirStockage().lire(fichier.nomStockage);
  if (!lu) {
    console.error("[stockage] fichier absent du disque");
    return refusEnvoi(404, "Ce fichier est introuvable.");
  }
  return new Response(lu.flux, {
    headers: {
      "Content-Type": estMimeAdmis(fichier.typeMime)
        ? fichier.typeMime
        : "application/octet-stream",
      "Content-Length": String(lu.taille),
      "Content-Disposition": disposition(fichier.nomOrigine),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
