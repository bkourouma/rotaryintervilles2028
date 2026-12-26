import type { Metadata } from "next";
import Link from "next/link";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { BoutonImprimer, EnTeteImpression } from "@/components/admin/finances/rapports/Impression";
import styles from "@/components/admin/finances/rapports/Page.module.css";
import { estVide, mentionArrete } from "@/components/admin/finances/rapports/presentation";
import { SousNavigationRapports } from "@/components/admin/finances/rapports/SousNavigation";
import { VueCompteRendu } from "@/components/admin/finances/rapports/VueCompteRendu";
import { Capsule } from "@/components/ui/Capsule";
import { lireCompteRenduFinancier } from "@/server/budget/actions/rapports";

const TITRE = "Compte rendu financier";

export const metadata: Metadata = { title: TITRE };

export default async function PageCompteRendu() {
  await exigerCompte();
  const { compteRendu, ...arrete } = exigerResultat(await lireCompteRenduFinancier());
  const mention = mentionArrete(arrete);

  return (
    <>
      <EnTetePage titre={TITRE} description="Recettes, dépenses et résultat de l’événement." />
      <SousNavigationRapports courant="compte-rendu" />
      {estVide(compteRendu) ? (
        <EtatVide
          titre="Rien à présenter pour l’instant"
          actions={
            <Capsule href="/admin/finances" couleur="lilas" taille="s">
              Voir le budget
            </Capsule>
          }
        >
          Le compte rendu se remplit tout seul avec les paiements confirmés, les recettes validées
          et les lignes de budget.
        </EtatVide>
      ) : (
        <>
          <EnTeteImpression titre={TITRE} detail={mention} />
          <div className={styles.situation} data-sans-impression>
            <div className={styles.commandes}>
              <LienFichier href="/api/budget/export">Exporter en CSV</LienFichier>
              <BoutonImprimer />
            </div>
            <p>{mention}</p>
            {arrete.dernierArrete ? (
              <Link href="/admin/finances/rapports/arretes" className={styles.lien}>
                Voir les arrêtés
              </Link>
            ) : null}
          </div>
          <VueCompteRendu compteRendu={compteRendu} />
        </>
      )}
    </>
  );
}
