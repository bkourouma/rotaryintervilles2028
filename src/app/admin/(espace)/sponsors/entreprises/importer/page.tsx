import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { CHEMIN_ENTREPRISES, CHEMIN_IMPORT } from "@/components/admin/sponsors/chemins";
import styles from "@/components/admin/sponsors/entreprises/Entreprises.module.css";
import { FormulaireImport } from "@/components/admin/sponsors/entreprises/FormulaireImport";
import { Texte } from "@/components/ui/Texte";
import { peutImporterSponsors } from "@/server/sponsors/droits";
import { COLONNES_IMPORT } from "@/server/sponsors/entreprises/import";

export const metadata: Metadata = { title: "Importer des entreprises" };

export default async function PageImportEntreprises() {
  const { profil } = await exigerAccesSponsoring();
  if (!profil || !peutImporterSponsors(profil)) return <ReserveSponsoring />;

  return (
    <>
      <EnTetePage
        titre="Importer des entreprises"
        description="Ajoute plusieurs entreprises en une fois, chacune avec un contact facultatif."
        parent={{ href: CHEMIN_ENTREPRISES, libelle: "Entreprises" }}
      />
      <div className={styles.page}>
        <Texte>
          Si une seule ligne est fausse, rien n’est importé. Une entreprise déjà enregistrée est
          signalée comme doublon et n’est jamais modifiée. Un fichier exporté d’ici ne se
          réimporte pas tel quel&nbsp;: retirez ses dernières colonnes, à partir de
          « Étape ».
        </Texte>
        <details>
          <summary className={styles.depli}>Les {COLONNES_IMPORT.length} colonnes, dans l’ordre</summary>
          <ol className={styles.colonnesCsv}>
            {COLONNES_IMPORT.map((colonne, rang) => (
              <li key={colonne}>
                {colonne.replace(" : ", "\u00A0: ")}
                {rang === 0 ? " (obligatoire)" : ""}
                {rang === 5 ? " (vide\u00A0: démarchage)" : ""}
              </li>
            ))}
          </ol>
        </details>
        <div className={styles.commandes}>
          <LienFichier href={`${CHEMIN_IMPORT}/modele`}>Télécharger le modèle</LienFichier>
        </div>
        <FormulaireImport />
      </div>
    </>
  );
}
