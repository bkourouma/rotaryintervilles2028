import { Mentions } from "@/components/pages/legal/Mentions";
import { metadonneesPage } from "@/components/pages/metadonnees";

export const metadata = metadonneesPage({
  titre: "Mentions légales",
  description: "Qui édite le site des Intervilles de Daloa 2028.",
  chemin: "/mentions-legales",
});

export default function MentionsLegalesPage() {
  return <Mentions />;
}
