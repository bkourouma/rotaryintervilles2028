// Dépôt sans JavaScript : voir `partage/relais.ts`.
import { CHEMIN_DEPOT, lienFiche } from "@/components/admin/documents/fiche/affichage";
import { relayer } from "@/components/admin/documents/partage/relais";
import { construireLien } from "@/components/admin/url";
import { recevoirDocument } from "@/server/documents/routes";

export function POST(request: Request): Promise<Response> {
  const adresse = new URL(request.url).searchParams;
  return relayer(request, {
    traiter: recevoirDocument,
    retour: construireLien(CHEMIN_DEPOT, {
      espace: adresse.get("espace"),
      dossier: adresse.get("dossier"),
    }),
    succes: (id) => ({
      destination: lienFiche(id),
      annonce: {
        type: "succes",
        titre: "Document déposé",
        detail: "Il est enregistré comme brouillon.",
      },
    }),
  });
}
