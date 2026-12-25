import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { FormulaireCreation } from "@/components/admin/comptes/FormulaireCreation";
import { ListeComptes } from "@/components/admin/comptes/ListeComptes";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { accorder } from "@/components/admin/format";
import { estAdministrateur, exigerCompte, exigerResultat } from "@/components/admin/garde";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { Titre } from "@/components/ui/Titre";
import { listerComptes } from "@/server/actions/comptes";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Comptes du comité" };

const CHEMIN = "/admin/comptes";

export default async function PageComptes() {
  const moi = await exigerCompte();
  if (!estAdministrateur(moi)) return <ReserveAdministrateurs />;

  const { comptes } = exigerResultat(await listerComptes());
  const actifs = comptes.filter((compte) => compte.actif).length;

  return (
    <>
      <EnTetePage
        titre="Comptes du comité"
        description={`${accorder(comptes.length, "compte")}, dont ${actifs} en service. Un compte par personne.`}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <section aria-labelledby="titre-comptes" className={styles.section}>
          <h2 id="titre-comptes" className="lecteur-seul">
            Comptes existants
          </h2>
          <ListeComptes comptes={comptes} moi={moi.acteur} retour={CHEMIN} />
        </section>
        <section id="nouveau" aria-labelledby="titre-nouveau" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-nouveau">
            Créer un compte
          </Titre>
          <FormulaireCreation retour={CHEMIN} />
        </section>
      </div>
    </>
  );
}
