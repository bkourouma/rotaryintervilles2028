import type { Metadata } from "next";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import { CHEMIN_ENTREPRISES } from "@/components/admin/sponsors/chemins";
import styles from "@/components/admin/sponsors/entreprises/Entreprises.module.css";
import { FormulaireEntreprise } from "@/components/admin/sponsors/entreprises/FormulaireEntreprise";
import { listerPorteursSponsoring } from "@/server/sponsors/actions/entreprises";
import { peutGererSponsors } from "@/server/sponsors/droits";

export const metadata: Metadata = { title: "Ajouter une entreprise" };

export default async function PageNouvelleEntreprise() {
  const { profil } = await exigerAccesSponsoring();
  if (!profil || !peutGererSponsors(profil)) return <ReserveSponsoring />;
  const { porteurs } = exigerResultat(await listerPorteursSponsoring());

  return (
    <>
      <EnTetePage
        titre="Ajouter une entreprise"
        description="Seule la raison sociale est obligatoire. Les contacts s’ajoutent ensuite sur la fiche."
        parent={{ href: CHEMIN_ENTREPRISES, libelle: "Entreprises" }}
      />
      <div className={styles.page}>
        <FormulaireEntreprise porteurs={porteurs} />
      </div>
    </>
  );
}
