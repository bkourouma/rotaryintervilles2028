import { Comite } from "@/components/pages/comite/Comite";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";
import { lireProfilsPublics } from "@/server/profils/lectures";

// Rendue à chaque requête : un profil masqué, ou un compte désactivé, disparaît aussitôt.
export const dynamic = "force-dynamic";

export const metadata = metadonneesPage({
  titre: "Comité d’organisation",
  description: espacer(
    "L’organisation des Intervilles de Daloa 2028 : un bureau, quatre pôles, treize commissions et la feuille de route publique.",
  ),
  chemin: "/comite",
});

export default async function ComitePage() {
  return <Comite profils={await lireProfilsPublics()} />;
}
