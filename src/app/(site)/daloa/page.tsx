import { Circuits } from "@/components/pages/daloa/Circuits";
import { OrBrun } from "@/components/pages/daloa/OrBrun";
import { Ouverture } from "@/components/pages/daloa/Ouverture";
import { Patrimoine } from "@/components/pages/daloa/Patrimoine";
import { Pourquoi } from "@/components/pages/daloa/Pourquoi";
import { Venir } from "@/components/pages/daloa/Venir";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";

export const metadata = metadonneesPage({
  titre: "Découvrir Daloa",
  description: espacer(
    "Daloa, cité des antilopes et carrefour du Haut-Sassandra : l’or brun, les singes sacrés de Gbétitapéa, le rocher d’Issia, les danses, et où dormir en ville.",
  ),
  chemin: "/daloa",
});

export default function DaloaPage() {
  return (
    <>
      <Ouverture />
      <Pourquoi />
      <OrBrun />
      <Patrimoine />
      <Circuits />
      <Venir />
    </>
  );
}
