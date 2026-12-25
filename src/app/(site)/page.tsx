import { ActionPublique } from "@/components/site/accueil/ActionPublique";
import { Bienvenue } from "@/components/site/accueil/Bienvenue";
import { Chiffres } from "@/components/site/accueil/Chiffres";
import { CinqJours } from "@/components/site/accueil/CinqJours";
import { Decouvrir } from "@/components/site/accueil/Decouvrir";
import { Formules } from "@/components/site/accueil/Formules";
import { Ouverture } from "@/components/site/accueil/Ouverture";
import { Partenaires } from "@/components/site/accueil/Partenaires";
import { Theme } from "@/components/site/accueil/Theme";

export default function AccueilPage() {
  return (
    <>
      <Ouverture />
      <CinqJours />
      <Theme />
      <ActionPublique />
      <Decouvrir />
      <Formules />
      <Partenaires />
      <Chiffres />
      <Bienvenue />
    </>
  );
}
