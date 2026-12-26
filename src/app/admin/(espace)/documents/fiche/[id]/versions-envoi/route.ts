// Envoi d’une nouvelle version sans JavaScript : voir `partage/relais.ts`.
import { lienFiche } from "@/components/admin/documents/fiche/affichage";
import { relayer } from "@/components/admin/documents/partage/relais";
import { recevoirVersion } from "@/server/documents/routes";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  return relayer(request, {
    traiter: (envoi) => recevoirVersion(envoi, id),
    // La page ouvre alors « Ajouter une version ».
    retour: `${lienFiche(id)}?envoi=refuse`,
    succes: () => ({
      destination: lienFiche(id),
      annonce: {
        type: "succes",
        titre: "Nouvelle version ajoutée",
        detail: "Elle est devenue la version courante.",
      },
    }),
  });
}
