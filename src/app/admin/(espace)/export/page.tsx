import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { ERREUR_FILTRES } from "@/components/admin/export/champs";
import { FormulairesExport, RappelConfidentialite } from "@/components/admin/export/FormulairesExport";
import { exigerCompte } from "@/components/admin/garde";
import { lireChoix, type ParametresUrl } from "@/components/admin/url";
import { Bandeau } from "@/components/ui/Bandeau";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Export" };

export default async function PageExport({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const refuse = lireChoix(await searchParams, "erreur", [ERREUR_FILTRES]) !== undefined;

  return (
    <>
      <EnTetePage
        titre="Export"
        description="Téléchargez les inscriptions au format CSV, à ouvrir dans un tableur."
      />
      <div className={styles.export}>
        {refuse ? (
          <Bandeau type="erreur" titre="Le fichier n’a pas été préparé">
            Vérifiez les filtres (le champ Club est limité à 100 caractères), puis recommencez.
          </Bandeau>
        ) : null}
        <RappelConfidentialite />
        <FormulairesExport />
      </div>
    </>
  );
}
