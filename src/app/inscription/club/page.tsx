import { InscriptionClub } from "@/components/inscription/club/InscriptionClub";
import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { metadonneesPage } from "@/components/pages/metadonnees";
import { COTISATION_CLUB_FCFA } from "@/content/formules";
import { formatFCFA } from "@/lib/format";

// Avec son adresse (og:url), pour que le lien s’affiche en aperçu une fois partagé.
export const metadata = metadonneesPage({
  titre: "Inscription d’un club",
  description: `Inscrivez votre club à la 45e Réunion Intervilles de Daloa. Cotisation à taux unique : ${formatFCFA(COTISATION_CLUB_FCFA)}.`,
  chemin: "/inscription/club",
});

export default async function PageInscriptionClub() {
  return <InscriptionClub mode={await lireModePaiement()} />;
}
