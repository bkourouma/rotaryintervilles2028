import { metadonneesPage } from "@/components/pages/metadonnees";
import { Causes } from "@/components/pages/programme/Causes";
import { Inscription } from "@/components/pages/programme/Inscription";
import { Jours } from "@/components/pages/programme/Jours";
import { Ouverture } from "@/components/pages/programme/Ouverture";
import { Village } from "@/components/pages/programme/Village";

export const metadata = metadonneesPage({
  titre: "Programme",
  description:
    "Le programme des Intervilles de Daloa, du mercredi au dimanche\u00A0: Grande Caravane, dépistage, agroforesterie, formations, Dîner Gala, panels et Bogats Beach.",
  chemin: "/programme",
});

export default function ProgrammePage() {
  return (
    <>
      <Ouverture />
      <Jours />
      <Causes />
      <Village />
      <Inscription />
    </>
  );
}
