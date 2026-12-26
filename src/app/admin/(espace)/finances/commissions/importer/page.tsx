import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte } from "@/components/admin/garde";
import styles from "@/components/admin/finances/budget/Budget.module.css";
import { FormulaireImport } from "@/components/admin/finances/budget/FormulaireImport";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { peutImporterBudget } from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";

import { importerFichier } from "./actions";

export const metadata: Metadata = { title: "Importer un budget" };

const CHEMIN = "/admin/finances/commissions/importer";

export default async function PageImport() {
  await exigerCompte();
  const profil = await profilConnecte();
  if (!profil || !peutImporterBudget(profil)) {
    return (
      <EtatVide
        niveau={1}
        titre="Page réservée"
        actions={<Capsule href="/admin/finances">Voir le budget</Capsule>}
      >
        L’import du budget revient à la trésorerie et aux administrateurs.
      </EtatVide>
    );
  }

  return (
    <>
      <EnTetePage
        titre="Importer un budget"
        description="Ajoute les lignes prévues de toutes les commissions en une fois."
        parent={{ href: "/admin/finances", libelle: "Budget" }}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <section className={styles.section}>
          <Texte>
            Trois colonnes, dans cet ordre{"\u00A0"}: commission, libellé,
            montant prévu en FCFA. Si une seule ligne est fausse, rien n’est
            importé. Une ligne déjà enregistrée n’est jamais modifiée.
          </Texte>
          <Texte>
            Le modèle ne contient que la ligne d’en-tête. Écrivez dessous une
            ligne par poste, les trois valeurs séparées par un point-virgule,
            par exemple «{"\u00A0"}
            Transport;Navettes;150000{"\u00A0"}».
          </Texte>
          <div className={styles.commandes}>
            <LienFichier href={`${CHEMIN}/modele`}>
              Télécharger le modèle
            </LienFichier>
          </div>
          <FormulaireImport action={importerFichier} retour={CHEMIN} />
        </section>
      </div>
    </>
  );
}
