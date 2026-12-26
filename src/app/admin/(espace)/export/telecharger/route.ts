// Cible des formulaires d’export. Ils postent pour que le champ « Club » ne passe pas dans
// l’adresse ; le moteur, seul à vérifier les droits et à journaliser, est appelé sur place.
import { GET as exporter } from "@/app/api/admin/export/route";
import { ERREUR_FILTRES, ROUTE_EXPORT } from "@/components/admin/export/champs";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";

const PAGE_EN_ERREUR = `/admin/export?erreur=${ERREUR_FILTRES}`;

/** 303 : le navigateur relit la page en GET. Adresse relative, insensible au mandataire. */
function redirection(adresse: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: adresse, "Cache-Control": "no-store" },
  });
}

/**
 * Le cookie de session est `SameSite=Strict` : un autre site ne l’envoie pas. Ce contrôle
 * écarte en plus un sous-domaine voisin, que le navigateur tient pour le même site.
 */
function memeOrigine({ headers }: Request): boolean {
  const provenance = headers.get("sec-fetch-site");
  if (provenance) return provenance === "same-origin" || provenance === "none";
  const origine = headers.get("origin");
  if (!origine) return true;
  return URL.parse(origine)?.host === (headers.get("x-forwarded-host") ?? headers.get("host"));
}

export async function POST(requete: Request): Promise<Response> {
  if (!memeOrigine(requete)) {
    return new Response("Demande refusée.", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!(await compteConnecte())) return redirection(CONNEXION_EXPIREE);

  let saisie: FormData;
  try {
    saisie = await requete.formData();
  } catch {
    return redirection(PAGE_EN_ERREUR);
  }
  const parametres = new URLSearchParams();
  for (const [nom, valeur] of saisie) {
    if (typeof valeur === "string") parametres.set(nom, valeur);
  }

  // Requête construite pour la fonction : elle ne part jamais sur le réseau.
  const reponse = await exporter(new Request(new URL(`${ROUTE_EXPORT}?${parametres}`, requete.url)));
  if (reponse.status === 401) return redirection(CONNEXION_EXPIREE);
  if (reponse.status === 400) return redirection(PAGE_EN_ERREUR);
  return reponse;
}
