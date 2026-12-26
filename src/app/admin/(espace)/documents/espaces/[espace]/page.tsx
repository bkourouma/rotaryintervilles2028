import type { Metadata } from "next";

import { Emplacement } from "@/components/admin/documents/bibliotheque/Emplacement";
import { exigerCompte } from "@/components/admin/garde";
import type { ParametresUrl } from "@/components/admin/url";

export const metadata: Metadata = { title: "Espace de documents" };

export default async function PageEspace({
  params,
  searchParams,
}: {
  params: Promise<{ espace: string }>;
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const { espace } = await params;
  return <Emplacement espace={espace} parametres={await searchParams} />;
}
