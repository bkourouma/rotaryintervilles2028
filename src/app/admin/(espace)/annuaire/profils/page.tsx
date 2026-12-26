import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { CHEMINS_PROFILS } from "@/components/admin/profils/commun/chemins";
import { repartir } from "@/components/admin/profils/gestion/affichage";
import styles from "@/components/admin/profils/gestion/Gestion.module.css";
import { ListeProfils } from "@/components/admin/profils/gestion/ListeProfils";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { lireAnnuaire } from "@/server/profils/actions/profils";
import { peutListerIncomplets } from "@/server/profils/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Profils du comité" };

export default async function PageGestionProfils() {
  await exigerCompte();
  const moi = await profilConnecte();
  if (!moi || !peutListerIncomplets(moi)) return <ReserveAdministrateurs />;
  const { incomplets, complets } = repartir(exigerResultat(await lireAnnuaire()).profils);

  return (
    <Colonne largeur={56}>
      <EnTetePage
        titre="Profils du comité"
        description="Les comptes actifs, ce qui manque à leur profil et ce que le site en montre."
        parent={{ href: CHEMINS_PROFILS.annuaire, libelle: "Annuaire" }}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <ListeProfils
          ancre="titre-incomplets"
          titre="Profils incomplets"
          vide="Tous les profils sont complets."
          profils={incomplets}
        />
        <ListeProfils
          ancre="titre-complets"
          titre="Profils complets"
          vide="Aucun profil n’est encore complet."
          profils={complets}
        />
      </div>
    </Colonne>
  );
}
