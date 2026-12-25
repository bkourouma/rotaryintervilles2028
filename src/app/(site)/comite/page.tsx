import { Comite } from "@/components/pages/comite/Comite";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";

export const metadata = metadonneesPage({
  titre: "Comité d’organisation",
  description: espacer(
    "L’organisation des Intervilles de Daloa 2028 : un bureau, quatre pôles, treize commissions et la feuille de route publique.",
  ),
  chemin: "/comite",
});

export default function ComitePage() {
  return <Comite />;
}
