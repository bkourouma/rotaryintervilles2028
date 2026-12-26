import { metadonneesPage } from "@/components/pages/metadonnees";
import { PagePartenaires } from "@/components/pages/partenaires/PagePartenaires";
import { formatConnu } from "@/components/pages/partenaires/format";
import { espacer } from "@/components/ui/Texte.typo";
import { lireSponsorsPublics } from "@/server/sponsors/public";

// Rendue à chaque requête : un sponsor retiré disparaît aussitôt.
export const dynamic = "force-dynamic";

export const metadata = metadonneesPage({
  titre: "Devenir partenaire",
  description: espacer(
    "Associez votre organisation aux Intervilles Rotary de Daloa, en février 2028 : formats de partenariat sur demande.",
  ),
  chemin: "/partenaires",
});

export default async function PartenairesPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string | string[] }>;
}) {
  // Seul un code connu est repris dans le formulaire.
  const format = formatConnu((await searchParams).format);
  return <PagePartenaires format={format} groupes={await lireSponsorsPublics()} />;
}
