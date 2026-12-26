import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { FormulaireImport } from "@/components/admin/finances/budget/FormulaireImport";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import {
  ajouterPrevision,
  enregistrerPrevision,
  importerFichier,
  retirerPrevision,
} from "@/components/admin/finances/recettes/actions";
import { Formulaire } from "@/components/admin/finances/recettes/Formulaire";
import {
  CHEMIN_PREVISIONS,
  CHEMIN_RECETTES,
  optionsCibles,
} from "@/components/admin/finances/recettes/logique";
import styles from "@/components/admin/finances/recettes/Recettes.module.css";
import { Montant } from "@/components/admin/Valeurs";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { lireParametresBudget } from "@/server/budget/actions/parametres";
import { listerPrevisions } from "@/server/budget/actions/previsions";
import { LIBELLES_TYPE_RECETTE_PREVUE } from "@/server/budget/constantes";

export const metadata: Metadata = { title: "Recettes prévues" };

export default async function PagePrevisions() {
  await exigerCompte();
  const { previsions, totalFcfa, droits } = exigerResultat(
    await listerPrevisions(),
  );
  const { categories } = exigerResultat(await lireParametresBudget());

  return (
    <>
      <EnTetePage
        titre="Recettes prévues"
        description="Ce que le comité attend, à comparer au réalisé."
        parent={{ href: CHEMIN_RECETTES, libelle: "Recettes" }}
      />
      <BandeauResultat />
      <div className={budget.page}>
        <section aria-labelledby="titre-previsions" className={budget.section}>
          <Titre niveau={2} taille="s" id="titre-previsions">
            Prévisions
          </Titre>
          {previsions.length === 0 ? (
            <EtatVide titre="Aucune recette prévue">
              {droits.gerer
                ? "Ajoutez une première prévision ci-dessous, ou importez un fichier CSV."
                : "Les prévisions apparaîtront quand la trésorerie ou un administrateur les aura saisies."}
            </EtatVide>
          ) : (
            <>
              <p>
                Total prévu{"\u00A0"}: <Montant valeur={totalFcfa} />
              </p>
              <ul className={budget.liste}>
                {previsions.map((prevision) => (
                  <li key={prevision.id} className={budget.fiche}>
                    <h3 className={styles.titre}>{prevision.libelle}</h3>
                    <div className={budget.ligneInfos}>
                      <span className={styles.montant}>
                        <Montant valeur={prevision.montantPrevuFcfa} />
                      </span>
                      <span>{LIBELLES_TYPE_RECETTE_PREVUE[prevision.type]}</span>
                    </div>
                    {droits.gerer ? (
                      <div className={budget.commandes}>
                        <Formulaire
                          action={enregistrerPrevision}
                          retour={CHEMIN_PREVISIONS}
                          champs={{ previsionId: prevision.id }}
                          saisies={[
                            ...(prevision.type === "SPONSORING"
                              ? []
                              : [
                                  {
                                    nom: "libelle",
                                    label: "Libellé",
                                    initiale: prevision.libelle,
                                    required: true,
                                  },
                                ]),
                            {
                              nom: "montantPrevuFcfa",
                              label: "Montant prévu (FCFA)",
                              inputMode: "numeric" as const,
                              initiale: String(prevision.montantPrevuFcfa),
                              required: true,
                            },
                          ]}
                          envoyer="Enregistrer la prévision"
                          depliant={{
                            ancre: `modifier-${prevision.id}`,
                            libelle: "Modifier",
                            precision: `la prévision «\u00A0${prevision.libelle}\u00A0»`,
                          }}
                        />
                        <ConfirmationAction
                          ancre={`supprimer-${prevision.id}`}
                          libelle="Supprimer"
                          precision={`la prévision «\u00A0${prevision.libelle}\u00A0»`}
                          couleurLibelle="lilas"
                          action={retirerPrevision}
                          retour={CHEMIN_PREVISIONS}
                          champs={{ previsionId: prevision.id }}
                          envoyer="Confirmer la suppression"
                          enCours="Suppression"
                          couleur="corail"
                        >
                          <p>
                            Elle ne comptera plus dans les recettes prévues. Les
                            recettes encaissées ne changent pas.
                          </p>
                        </ConfirmationAction>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {droits.gerer ? (
          <>
            <section aria-labelledby="titre-ajout" className={budget.section}>
              <Titre niveau={2} taille="s" id="titre-ajout">
                Ajouter une prévision
              </Titre>
              <Formulaire
                action={ajouterPrevision}
                retour={CHEMIN_PREVISIONS}
                saisies={[
                  {
                    nom: "cible",
                    label: "Recette prévue",
                    options: optionsCibles(categories),
                    required: true,
                  },
                  {
                    nom: "libelle",
                    label: "Libellé (facultatif)",
                    aide: "Vide\u00A0: le nom de la recette. Ignoré pour le sponsoring. N’écrivez pas le nom d’une entreprise sponsor.",
                  },
                  {
                    nom: "montantPrevuFcfa",
                    label: "Montant prévu (FCFA)",
                    inputMode: "numeric",
                    required: true,
                  },
                ]}
                envoyer="Ajouter la prévision"
              />
            </section>

            <section aria-labelledby="titre-import" className={budget.section}>
              <Titre niveau={2} taille="s" id="titre-import">
                Importer des prévisions
              </Titre>
              <Texte>
                Quatre colonnes{"\u00A0"}: type, cible, libellé, montant prévu en
                FCFA. La cible est la formule pour les inscriptions, la catégorie
                pour les autres recettes, vide sinon. Si une seule ligne est
                fausse, rien n’est importé. Une ligne identique à une prévision
                enregistrée est ignorée.
              </Texte>
              <div className={budget.commandes}>
                <LienFichier href={`${CHEMIN_PREVISIONS}/modele`}>
                  Télécharger le modèle
                </LienFichier>
              </div>
              <FormulaireImport
                action={importerFichier}
                retour={CHEMIN_PREVISIONS}
              />
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}
