import type { Metadata } from "next";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import {
  estAdministrateur,
  exigerCompte,
  exigerResultat,
} from "@/components/admin/garde";
import { ReserveAdministrateurs } from "@/components/admin/ReserveAdministrateurs";
import { Marque } from "@/components/admin/Statut";
import { Montant } from "@/components/admin/Valeurs";
import styles from "@/components/admin/finances/budget/Budget.module.css";
import { messageApprobateurs } from "@/components/admin/finances/budget/calculs";
import { FormulaireChamps } from "@/components/admin/finances/budget/FormulaireChamps";
import { Bandeau } from "@/components/ui/Bandeau";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { listerComptesProjet } from "@/server/projet/actions/appartenances";
import { lireSeuilApprobation } from "@/server/projet/actions/budget";

import { accorder, enregistrerSeuil, retirer } from "./actions";

export const metadata: Metadata = { title: "Réglages des finances" };

const CHEMIN = "/admin/finances/reglages";

export default async function PageReglages() {
  const moi = await exigerCompte();
  if (!estAdministrateur(moi)) return <ReserveAdministrateurs />;

  const { seuilFcfa } = exigerResultat(await lireSeuilApprobation());
  const { comptes } = exigerResultat(await listerComptesProjet());
  const alerte = messageApprobateurs(comptes);
  // Un compte désactivé ne figure que s’il garde une habilitation à retirer.
  const affiches = comptes.filter(
    (compte) => compte.actif || compte.tresorerie,
  );

  return (
    <>
      <EnTetePage
        titre="Réglages des finances"
        description="Seuil de seconde approbation et comptes de trésorerie."
        parent={{ href: "/admin/finances", libelle: "Budget" }}
      />
      <BandeauResultat />
      <div className={styles.page}>
        {alerte ? (
          <Bandeau
            type="erreur"
            titre="Les dépenses risquent de rester bloquées"
          >
            {alerte}
          </Bandeau>
        ) : null}

        <section aria-labelledby="titre-seuil" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-seuil">
            Seuil de seconde approbation
          </Titre>
          <Texte>
            {seuilFcfa === null ? (
              "Aucun seuil : une seule approbation suffit, quel que soit le montant."
            ) : (
              <>
                Au-delà de <Montant valeur={seuilFcfa} />, une dépense demande
                une seconde approbation, par un administrateur différent.
              </>
            )}
          </Texte>
          <Texte>
            La personne qui saisit ou modifie une dépense ne l’approuve jamais.
            Au-delà du seuil, il faut donc deux comptes habilités autres
            qu’elle, dont un administrateur pour la seconde approbation.
          </Texte>
          <FormulaireChamps
            action={enregistrerSeuil}
            retour={CHEMIN}
            saisies={[
              {
                nom: "seuilFcfa",
                label: "Seuil (FCFA)",
                aide: "Laissez vide pour une seule approbation.",
                inputMode: "numeric",
                initiale: seuilFcfa === null ? "" : String(seuilFcfa),
              },
            ]}
            envoyer="Enregistrer le seuil"
          />
        </section>

        <section aria-labelledby="titre-tresorerie" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-tresorerie">
            Comptes de trésorerie
          </Titre>
          <Texte>
            Un compte de trésorerie gère les lignes du budget, saisit, approuve
            et paie les dépenses. Un administrateur le peut déjà.
          </Texte>
          <ul className={`${styles.liste} ${styles.comptes}`}>
            {affiches.map((compte) => (
              <li key={compte.id} className={styles.fiche}>
                <Titre niveau={3} taille="s">
                  {compte.nom}
                </Titre>
                <div className={styles.ligneInfos}>
                  <span>{compte.email}</span>
                  {compte.role === "ADMINISTRATEUR" ? (
                    <span>Administrateur</span>
                  ) : null}
                  {compte.actif ? null : (
                    <Marque ton="barre" signe="barre">
                      Désactivé
                    </Marque>
                  )}
                  {compte.tresorerie ? (
                    <Marque ton="terre" signe="coche">
                      Trésorerie
                    </Marque>
                  ) : null}
                </div>
                <div className={styles.commandes}>
                  {compte.tresorerie ? (
                    <ConfirmationAction
                      ancre={`retirer-${compte.id}`}
                      libelle="Retirer la trésorerie"
                      precision={`à ${compte.nom}`}
                      couleurLibelle="lilas"
                      action={retirer}
                      retour={CHEMIN}
                      champs={{ compteId: compte.id }}
                      envoyer="Confirmer le retrait"
                      enCours="Retrait"
                      couleur="corail"
                    >
                      <p>
                        Ce compte ne pourra plus agir au titre de la trésorerie.
                        Ses approbations déjà données restent comptées.
                      </p>
                    </ConfirmationAction>
                  ) : compte.role === "ADMINISTRATEUR" ? null : (
                    <ConfirmationAction
                      ancre={`accorder-${compte.id}`}
                      libelle="Accorder la trésorerie"
                      precision={`à ${compte.nom}`}
                      couleurLibelle="lilas"
                      action={accorder}
                      retour={CHEMIN}
                      champs={{ compteId: compte.id }}
                      envoyer="Confirmer l’habilitation"
                      enCours="Habilitation"
                    >
                      <p>
                        Ce compte pourra gérer les lignes du budget, saisir,
                        approuver et payer des dépenses.
                      </p>
                    </ConfirmationAction>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
