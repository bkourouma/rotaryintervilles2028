import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { CHEMIN_ENTREPRISES } from "@/components/admin/sponsors/chemins";
import styles from "@/components/admin/sponsors/fiche/Fiche.module.css";
import { adresseLogo, lireFiche } from "@/components/admin/sponsors/fiche/lecture";
import {
  SectionAffichage,
  SectionEngagement,
  SectionEtape,
  SectionIdentite,
  TeteFiche,
} from "@/components/admin/sponsors/fiche/Sections";
import { SectionVersements } from "@/components/admin/sponsors/fiche/SectionVersements";
import { SectionContacts } from "@/components/admin/sponsors/suivi/SectionContacts";
import { SectionContreparties } from "@/components/admin/sponsors/suivi/SectionContreparties";
import { lireJournal, SectionEchanges } from "@/components/admin/sponsors/suivi/SectionEchanges";
import { listerContreparties } from "@/server/sponsors/actions/contreparties";
import { lireEngagementSponsor } from "@/server/sponsors/actions/engagements";
import { listerPorteursSponsoring } from "@/server/sponsors/actions/entreprises";

// Sans le nom : le titre d’une page finit dans l’historique du navigateur.
export const metadata: Metadata = { title: "Fiche d’une entreprise" };

export default async function PageFicheEntreprise({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { habilite } = await exigerAccesSponsoring();
  if (!habilite) return <ReserveSponsoring />;

  const entreprise = await lireFiche((await params).id);
  const [lu, comptes, echanges, lues] = await Promise.all([
    lireEngagementSponsor(entreprise.id),
    listerPorteursSponsoring(),
    lireJournal(entreprise.id),
    listerContreparties(entreprise.id),
  ]);
  const suivi = exigerResultat(lu);
  // Comptes qui ont accès au module : il en faut au moins deux pour valider un versement.
  const seulCompte = exigerResultat(comptes).porteurs.length < 2;
  const logo = adresseLogo(entreprise);

  return (
    <>
      <EnTetePage
        titre={entreprise.raisonSociale}
        parent={{ href: CHEMIN_ENTREPRISES, libelle: "Entreprises" }}
      />
      <BandeauResultat />
      <div className={styles.fiche}>
        <TeteFiche
          entreprise={entreprise}
          suivi={suivi}
          echanges={echanges}
          contreparties={exigerResultat(lues).contreparties}
        />
        <SectionIdentite entreprise={entreprise} logo={logo} />
        <SectionContacts entreprise={entreprise} />
        <SectionEtape entreprise={entreprise} />
        <SectionEngagement entreprise={entreprise} suivi={suivi} />
        <SectionVersements
          entrepriseId={entreprise.id}
          suivi={suivi}
          seulCompte={seulCompte}
        />
        <SectionEchanges entreprise={entreprise} />
        <SectionContreparties entreprise={entreprise} />
        <SectionAffichage entreprise={entreprise} engagement={suivi.engagement} logo={logo} />
      </div>
    </>
  );
}
