import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, formatDate } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Montant } from "@/components/admin/Valeurs";
import styles from "@/components/admin/finances/budget/Budget.module.css";
import { separerCommissions } from "@/components/admin/finances/budget/calculs";
import { toutesLesDepenses } from "@/components/admin/finances/budget/depenses";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { SyntheseMontants } from "@/components/admin/finances/budget/Synthese";
import { etatDepense, MarqueDepense } from "@/components/admin/finances/etat";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { syntheseBudget } from "@/server/projet/actions/budget";
import {
  peutImporterBudget,
  peutReglerSeuilApprobation,
} from "@/server/projet/droits";
import { profilConnecte } from "@/server/projet/profil";

export const metadata: Metadata = { title: "Budget" };

export default async function PageBudget() {
  await exigerCompte();
  const { commissions, global } = exigerResultat(await syntheseBudget());
  const profil = await profilConnecte();
  const importer = profil !== null && peutImporterBudget(profil);
  const regler = profil !== null && peutReglerSeuilApprobation(profil);
  const aApprouver = (await toutesLesDepenses({ enAttente: true })).filter(
    ({ droits }) => droits.valider,
  );
  const sansLigne = commissions.every(({ lignes }) => lignes.length === 0);
  const [suivies, sansBudget] = separerCommissions(commissions);

  return (
    <>
      <EnTetePage
        titre="Budget"
        description="Prévu, engagé, payé et reste, commission par commission."
      />
      <BandeauResultat />
      <div className={styles.page}>
        {aApprouver.length > 0 ? (
          <section
            aria-labelledby="titre-approuver"
            className={styles.aApprouver}
          >
            <Titre niveau={2} taille="s" id="titre-approuver">
              À approuver par vous
            </Titre>
            <p className={styles.note}>
              {accorder(
                aApprouver.length,
                "dépense attend",
                "dépenses attendent",
              )}{" "}
              votre approbation.
            </p>
            <ul className={styles.liste}>
              {aApprouver.map((depense) => (
                <li
                  key={depense.id}
                  className={`${styles.fiche} ${styles.cliquable}`}
                >
                  <Link
                    href={`/admin/finances/depenses/${depense.id}`}
                    className={styles.lien}
                  >
                    {depense.libelle}
                  </Link>
                  <div className={styles.ligneInfos}>
                    <span className={styles.montant}>
                      <Montant valeur={depense.montantFcfa} />
                    </span>
                    <span>
                      {depense.commissionNom}, {depense.ligneLibelle}
                    </span>
                    <span>
                      {formatDate(new Date(`${depense.date}T00:00:00Z`))}
                    </span>
                    <MarqueDepense etat={etatDepense(depense)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav aria-label="Actions sur le budget" className={styles.commandes}>
          <Capsule href="/admin/finances/depenses" couleur="lilas" taille="s">
            Toutes les dépenses
          </Capsule>
          <LienFichier href="/api/projet/export/budget">
            Exporter en CSV
          </LienFichier>
          {importer ? (
            <Capsule
              href="/admin/finances/commissions/importer"
              couleur="lilas"
              taille="s"
            >
              Importer un budget
            </Capsule>
          ) : null}
          {regler ? (
            <Capsule href="/admin/finances/reglages" couleur="lilas" taille="s">
              Réglages
            </Capsule>
          ) : null}
        </nav>

        {sansLigne ? (
          <EtatVide titre="Aucune ligne de budget">
            {importer
              ? "Importez un fichier CSV, ou ouvrez une commission pour ajouter sa première ligne."
              : "Les montants apparaîtront quand la trésorerie ou un administrateur aura saisi les lignes prévues."}
          </EtatVide>
        ) : null}

        {global ? (
          <section aria-labelledby="titre-total" className={styles.section}>
            <Titre niveau={2} taille="s" id="titre-total">
              Total général
            </Titre>
            <div className={styles.fiche}>
              <SyntheseMontants montants={global} />
              {global.annuleFcfa > 0 ? (
                <p className={styles.note}>
                  Dépenses annulées, hors totaux{"\u00A0"}:{" "}
                  <Montant valeur={global.annuleFcfa} />
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {suivies.length > 0 ? (
          <section
            aria-labelledby="titre-commissions"
            className={styles.section}
          >
            <Titre niveau={2} taille="s" id="titre-commissions">
              Par commission
            </Titre>
            <ul className={styles.liste}>
              {suivies.map((budget) => (
                <li key={budget.commission} className={styles.fiche}>
                  <h3>
                    <Link
                      href={`/admin/finances/commissions/${budget.commission}`}
                      className={styles.lien}
                    >
                      {budget.nom}
                    </Link>
                  </h3>
                  <SyntheseMontants montants={budget} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {sansBudget.length > 0 ? (
          <section
            aria-labelledby="titre-sans-budget"
            className={styles.section}
          >
            <Titre niveau={2} taille="s" id="titre-sans-budget">
              Sans budget
            </Titre>
            <ul className={styles.compacte}>
              {sansBudget.map(({ commission, nom }) => (
                <li key={commission}>
                  <Link
                    href={`/admin/finances/commissions/${commission}`}
                    className={styles.lien}
                  >
                    {nom}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
