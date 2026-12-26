import type { Metadata } from "next";

import { Emplacement } from "@/components/admin/documents/bibliotheque/Emplacement";
import { exigerCompte } from "@/components/admin/garde";
import type { ParametresUrl } from "@/components/admin/url";

// Titre fixe : le nom d’un dossier invisible ne doit pas apparaître dans l’onglet.
export const metadata: Metadata = { title: "Dossier de documents" };

export default async function PageDossier({
  params,
  searchParams,
}: {
  params: Promise<{ espace: string; dossierId: string }>;
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const { espace, dossierId } = await params;
  return (
    <Emplacement
      espace={espace}
      dossierId={dossierId}
      parametres={await searchParams}
    />
  );
}
