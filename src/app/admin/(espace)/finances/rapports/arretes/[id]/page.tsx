import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { CHEMIN_ARRETES, lienExportArrete } from "@/components/admin/finances/arretes/chemins";
import { auteurArrete, titreArrete } from "@/components/admin/finances/arretes/logique";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { BoutonImprimer, EnTeteImpression } from "@/components/admin/finances/rapports/Impression";
import styles from "@/components/admin/finances/rapports/Page.module.css";
import { SousNavigationRapports } from "@/components/admin/finances/rapports/SousNavigation";
import { VueCompteRendu } from "@/components/admin/finances/rapports/VueCompteRendu";
import { Bandeau } from "@/components/ui/Bandeau";
import { lireArrete } from "@/server/budget/actions/arretes";

export const metadata: Metadata = { title: "Arrêté des comptes" };

export default async function PageArrete({ params }: { params: Promise<{ id: string }> }) {
  await exigerCompte();
  const { id } = await params;
  const lu = await lireArrete({ arreteId: id });
  if (!lu.ok && lu.erreurs.arreteId) notFound();
  const arrete = exigerResultat(lu);
  const titre = titreArrete(arrete);

  return (
    <>
      <EnTetePage titre={titre} parent={{ href: CHEMIN_ARRETES, libelle: "Arrêtés" }} />
      <SousNavigationRapports courant="arretes" />
      <BandeauResultat />
      <EnTeteImpression titre={titre} detail={auteurArrete(arrete)} />
      {arrete.integre ? null : (
        <Bandeau type="erreur" titre="Cet arrêté a été altéré">
          Son contenu ne correspond plus à ce qui a été enregistré. Ne vous fiez pas à ces chiffres
          et prévenez un administrateur.
        </Bandeau>
      )}
      <div className={styles.situation}>
        <p data-sans-impression>{auteurArrete(arrete)}</p>
        {arrete.note ? <p>Note{"\u00A0"}: {arrete.note}</p> : null}
        <div className={styles.commandes} data-sans-impression>
          <LienFichier href={lienExportArrete(arrete.id)}>Exporter en CSV</LienFichier>
          <BoutonImprimer />
        </div>
      </div>
      <VueCompteRendu compteRendu={arrete.compteRendu} />
    </>
  );
}
