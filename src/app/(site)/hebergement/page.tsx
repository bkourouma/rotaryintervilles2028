import { Hebergement } from "@/components/pages/hebergement/Hebergement";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";

export const metadata = metadonneesPage({
  titre: "Hébergement",
  description: espacer(
    "Où dormir à Daloa pour les Intervilles de février 2028 : l’Hôtel La Grâce, ses tarifs, la capacité de la ville et les navettes.",
  ),
  chemin: "/hebergement",
});

export default function HebergementPage() {
  return <Hebergement />;
}
