import { PageContact } from "@/components/pages/contact/PageContact";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { espacer } from "@/components/ui/Texte.typo";

export const metadata = metadonneesPage({
  titre: "Contact",
  description: espacer(
    "Écrivez au comité d’organisation des Intervilles Rotary de Daloa, février 2028.",
  ),
  chemin: "/contact",
});

export default function ContactPage() {
  return <PageContact />;
}
