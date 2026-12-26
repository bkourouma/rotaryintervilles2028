import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Colonne } from "@/components/admin/communication/commun/Colonne";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { estAdministrateur, exigerCompte, exigerResultat } from "@/components/admin/garde";
import { CHEMINS_PROFILS } from "@/components/admin/profils/commun/chemins";
import { EditionProfil } from "@/components/admin/profils/edition/EditionProfil";
import { Capsule } from "@/components/ui/Capsule";
import { lireMonProfil } from "@/server/profils/actions/profils";

export const metadata: Metadata = { title: "Mon profil" };

export default async function PageMonProfil() {
  const compte = await exigerCompte();
  const { profil } = exigerResultat(await lireMonProfil());

  return (
    <Colonne largeur={64}>
      <EnTetePage titre="Mon profil">
        {estAdministrateur(compte) ? (
          <Capsule href={CHEMINS_PROFILS.gestion} couleur="lilas" taille="s">
            Gérer les profils
          </Capsule>
        ) : null}
      </EnTetePage>
      <BandeauResultat />
      <EditionProfil fiche={profil} />
    </Colonne>
  );
}
