import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { CHEMINS_PROFILS } from "@/components/admin/profils/commun/chemins";
import { nomAffiche } from "@/components/admin/profils/edition/affichage";
import { EditionProfil } from "@/components/admin/profils/edition/EditionProfil";
import styles from "@/components/admin/profils/gestion/Gestion.module.css";
import { PublicationSite } from "@/components/admin/profils/gestion/PublicationSite";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { Capsule } from "@/components/ui/Capsule";
import { lireProfilMembre } from "@/server/profils/actions/profils";
import { peutListerIncomplets } from "@/server/profils/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Corriger un profil" };

export default async function PageCorrigerProfil({
  params,
}: {
  params: Promise<{ compteId: string }>;
}) {
  await exigerCompte();
  const moi = await profilConnecte();
  // La section est celle de l’administration : un titulaire passe par « Mon profil ».
  if (!moi || !peutListerIncomplets(moi)) return <ReserveAdministrateurs />;
  const { compteId } = await params;
  const lu = await lireProfilMembre(compteId);
  if (!lu.ok && lu.erreurs.compteId) {
    return (
      <EtatVide
        niveau={1}
        titre="Profil introuvable"
        actions={<Capsule href={CHEMINS_PROFILS.gestion}>Voir les profils du comité</Capsule>}
      >
        Ce compte n’existe pas.
      </EtatVide>
    );
  }
  const { profil } = exigerResultat(lu);

  return (
    <Colonne largeur={64}>
      <EnTetePage
        titre={nomAffiche(profil)}
        description="Correction du profil."
        parent={{ href: CHEMINS_PROFILS.gestion, libelle: "Profils du comité" }}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <PublicationSite fiche={profil} />
        <EditionProfil fiche={profil} compteId={profil.compteId} />
      </div>
    </Colonne>
  );
}
