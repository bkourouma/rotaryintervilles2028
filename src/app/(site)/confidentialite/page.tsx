import { Confidentialite } from "@/components/pages/legal/Confidentialite";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";

export const metadata = metadonneesPage({
  titre: "Confidentialité",
  description: espacer(
    "Les données enregistrées par le site des Intervilles de Daloa 2028 : contact, partenariat, inscription.",
  ),
  chemin: "/confidentialite",
});

export default function ConfidentialitePage() {
  return <Confidentialite />;
}
