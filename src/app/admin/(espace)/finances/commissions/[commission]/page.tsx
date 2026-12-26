import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { formatDate } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Montant } from "@/components/admin/Valeurs";
import styles from "@/components/admin/finances/budget/Budget.module.css";
import { toutesLesDepenses } from "@/components/admin/finances/budget/depenses";
import { FormulaireChamps } from "@/components/admin/finances/budget/FormulaireChamps";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { SyntheseMontants } from "@/components/admin/finances/budget/Synthese";
import { etatDepense, MarqueDepense } from "@/components/admin/finances/etat";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { budgetCommission } from "@/server/projet/actions/budget";
import { estCommission, nomCommission } from "@/server/projet/referentiel";

import { ajouterLigne, modifierLigne, supprimerLigne } from "./actions";

interface Props {
  params: Promise<{ commission: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { commission } = await params;
  return {
    title: estCommission(commission)
      ? `Budget ${nomCommission(commission)}`
      : "Budget",
  };
}

const CHAMPS_LIGNE = [
  { nom: "libelle", label: "Libellé", maxLength: 150, required: true },
  {
    nom: "montantPrevuFcfa",
    label: "Montant prévu (FCFA)",
    inputMode: "numeric" as const,
    required: true,
  },
];

export default async function PageBudgetCommission({ params }: Props) {
  await exigerCompte();
  const { commission } = await params;
  if (!estCommission(commission)) notFound();

  const budget = exigerResultat(await budgetCommission(commission));
  const depenses = await toutesLesDepenses({ commission });
  const { gererLignes, saisirDepense } = budget.droits;
  const chemin = `/admin/finances/commissions/${commission}`;
  const nouvelle = `/admin/finances/depenses/nouvelle?commission=${commission}`;

  return (
    <>
      <EnTetePage
        titre={budget.nom}
        description="Budget de la commission."
        parent={{ href: "/admin/finances", libelle: "Budget" }}
      />
      <BandeauResultat />
      <div className={styles.page}>
        <div className={styles.commandes}>
          {saisirDepense && budget.lignes.length > 0 ? (
            <Capsule href={nouvelle} taille="s">
              Saisir une dépense
            </Capsule>
          ) : null}
          <LienFichier
            href={`/api/projet/export/budget?commission=${commission}`}
          >
            Exporter en CSV
          </LienFichier>
        </div>

        <section aria-labelledby="titre-synthese" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-synthese">
            Synthèse
          </Titre>
          <div className={styles.fiche}>
            <SyntheseMontants montants={budget} />
            {budget.enAttenteValidationFcfa > 0 ? (
              <p className={styles.note}>
                En attente d’approbation, compris dans l’engagé{"\u00A0"}:{" "}
                <Montant valeur={budget.enAttenteValidationFcfa} />
              </p>
            ) : null}
            {budget.annuleFcfa > 0 ? (
              <p className={styles.note}>
                Dépenses annulées, hors totaux{"\u00A0"}:{" "}
                <Montant valeur={budget.annuleFcfa} />
              </p>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="titre-lignes" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-lignes">
            Lignes prévues et dépenses
          </Titre>
          {budget.lignes.length === 0 ? (
            <EtatVide titre="Aucune ligne de budget">
              {gererLignes
                ? "Ajoutez la première ligne ci-dessous : les dépenses se saisissent ensuite sur une ligne."
                : "La trésorerie ou un administrateur ajoute les lignes prévues. Les dépenses se saisissent ensuite."}
            </EtatVide>
          ) : (
            <ul className={styles.liste}>
              {budget.lignes.map((ligne) => {
                const siennes = depenses.filter(
                  ({ ligneId }) => ligneId === ligne.id,
                );
                return (
                  <li key={ligne.id} className={styles.fiche}>
                    <Titre niveau={3} taille="s">
                      {ligne.libelle}
                    </Titre>
                    <SyntheseMontants montants={ligne} />
                    {saisirDepense || gererLignes ? (
                      <div className={styles.commandes}>
                        {saisirDepense ? (
                          <Capsule
                            href={`${nouvelle}&ligne=${ligne.id}`}
                            couleur="lilas"
                            taille="s"
                          >
                            Saisir une dépense
                            <span className="lecteur-seul">
                              {" "}
                              sur {ligne.libelle}
                            </span>
                          </Capsule>
                        ) : null}
                        {gererLignes ? (
                          <FormulaireChamps
                            action={modifierLigne}
                            retour={chemin}
                            champs={{ ligneId: ligne.id }}
                            saisies={[
                              { ...CHAMPS_LIGNE[0], initiale: ligne.libelle },
                              {
                                ...CHAMPS_LIGNE[1],
                                initiale: String(ligne.prevuFcfa),
                              },
                            ]}
                            envoyer="Enregistrer la ligne"
                            depliant={{
                              ancre: `modifier-${ligne.id}`,
                              libelle: "Modifier",
                              precision: `la ligne ${ligne.libelle}`,
                            }}
                          />
                        ) : null}
                        {gererLignes && siennes.length === 0 ? (
                          <ConfirmationAction
                            ancre={`supprimer-${ligne.id}`}
                            libelle="Supprimer"
                            precision={`la ligne ${ligne.libelle}`}
                            couleurLibelle="lilas"
                            action={supprimerLigne}
                            retour={chemin}
                            champs={{ ligneId: ligne.id }}
                            envoyer="Supprimer la ligne"
                            enCours="Suppression"
                            couleur="corail"
                          >
                            <p>
                              La ligne sera supprimée définitivement du budget.
                            </p>
                          </ConfirmationAction>
                        ) : null}
                      </div>
                    ) : null}
                    {siennes.length === 0 ? (
                      <p className={styles.note}>
                        Aucune dépense sur cette ligne.
                      </p>
                    ) : (
                      <ul
                        className={styles.liste}
                        aria-label={`Dépenses de ${ligne.libelle}`}
                      >
                        {siennes.map((depense) => (
                          <li
                            key={depense.id}
                            className={`${styles.depense} ${depense.annulation ? styles.annulee : ""}`}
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
                                {formatDate(
                                  new Date(`${depense.date}T00:00:00Z`),
                                )}
                              </span>
                              <MarqueDepense etat={etatDepense(depense)} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {gererLignes ? (
          <section aria-labelledby="titre-ajout" className={styles.section}>
            <Titre niveau={2} taille="s" id="titre-ajout">
              Ajouter une ligne
            </Titre>
            <FormulaireChamps
              action={ajouterLigne}
              retour={chemin}
              champs={{ commission }}
              saisies={CHAMPS_LIGNE}
              envoyer="Ajouter la ligne"
            />
          </section>
        ) : null}
      </div>
    </>
  );
}
