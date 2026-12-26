import { ActionPublique } from "@/components/site/accueil/ActionPublique";
import { Bienvenue } from "@/components/site/accueil/Bienvenue";
import { Chiffres } from "@/components/site/accueil/Chiffres";
import { CinqJours } from "@/components/site/accueil/CinqJours";
import { Decouvrir } from "@/components/site/accueil/Decouvrir";
import { Formules } from "@/components/site/accueil/Formules";
import { Ouverture } from "@/components/site/accueil/Ouverture";
import { Partenaires } from "@/components/site/accueil/Partenaires";
import { Theme } from "@/components/site/accueil/Theme";
import { metadonneesAccueil } from "@/components/pages/metadonnees";
import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { lireSponsorsPublics } from "@/server/sponsors/public";

export const metadata = metadonneesAccueil;

// Rendue à chaque requête : un sponsor retiré disparaît aussitôt.
export const dynamic = "force-dynamic";

export default async function AccueilPage() {
  const [mode, groupes] = await Promise.all([lireModePaiement(), lireSponsorsPublics()]);
  return (
    <>
      <Ouverture />
      <CinqJours />
      <Theme />
      <ActionPublique />
      <Decouvrir />
      <Formules mode={mode} />
      <Partenaires groupes={groupes} />
      <Chiffres />
      <Bienvenue />
    </>
  );
}
