import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { Parcours } from "@/components/inscription/parcours/Parcours";
import { metadonneesPage } from "@/components/pages/metadonnees";

// Avec son adresse (og:url), pour que le lien d’inscription s’affiche en aperçu une fois partagé.
export const metadata = metadonneesPage({
  titre: "Inscription",
  description:
    "Inscrivez-vous, seul ou en groupe, à la 45e Réunion Intervilles des Clubs Rotary de Côte d’Ivoire, à Daloa, en février 2028.",
  chemin: "/inscription",
});

export default async function PageInscription() {
  return <Parcours mode={await lireModePaiement()} />;
}
