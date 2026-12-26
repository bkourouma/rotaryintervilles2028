import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { FormulaireCompteRendu } from "@/components/admin/projet/reunions/FormulaireCompteRendu";
import { LIGNES_VIDES_CREATION, lignesVides } from "@/components/admin/projet/reunions/saisies";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { PageReservee } from "@/components/admin/projet/socle/Etats";
import { listerComptesPresentables, listerComptesRendus } from "@/server/projet/actions/reunions";
import { LIBELLE_PLENIERE, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Nouveau compte rendu" };

const CHEMIN = "/admin/projet/reunions";

export default async function PageNouveauCompteRendu() {
  await exigerCompte();
  const { commissionsCreables, peutCreerPleniere } = exigerResultat(
    await listerComptesRendus({ parPage: 1 }),
  );
  const commissions = [
    ...(peutCreerPleniere ? [{ valeur: "", libelle: LIBELLE_PLENIERE }] : []),
    ...commissionsCreables.map((c) => ({ valeur: c, libelle: nomCommission(c) })),
  ];
  if (commissions.length === 0) {
    return (
      <PageReservee
        texte="Les comptes rendus sont rédigés par les responsables de commission et les administrateurs."
        retour={{ href: CHEMIN, libelle: "Revenir aux réunions" }}
      />
    );
  }
  const premiere = commissions[0].valeur;
  const { comptes } = exigerResultat(
    await listerComptesPresentables(premiere ? { commission: premiere } : {}),
  );

  return (
    <>
      <EnTetePage
        titre="Nouveau compte rendu"
        description="Il reste en brouillon tant que vous ne le publiez pas."
        parent={{ href: CHEMIN, libelle: "Réunions" }}
      />
      <BandeauProjet />
      <FormulaireCompteRendu
        retour={`${CHEMIN}/nouveau`}
        commissions={commissions}
        comptes={comptes}
        initial={{
          titre: "",
          date: "",
          commission: premiere,
          lieu: "",
          lienVisio: "",
          ordreDuJour: "",
          presentIds: [],
          invites: "",
          decisions: "",
          actions: lignesVides(LIGNES_VIDES_CREATION),
        }}
      />
    </>
  );
}
