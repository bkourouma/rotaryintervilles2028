// Vue d’ensemble du budget : alertes, soldes, recettes et dépenses, tels que le serveur les donne.
import Link from "next/link";
import type { ReactNode } from "react";

import { accorder } from "@/components/admin/format";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import {
  formatJour,
  mentionArrete,
} from "@/components/admin/finances/rapports/presentation";
import { Marque } from "@/components/admin/Statut";
import { Montant } from "@/components/admin/Valeurs";
import { Titre } from "@/components/ui/Titre";
import type { TableauDeBord } from "@/server/budget/rapports/lectures";

import {
  aDesAlertes,
  CHEMIN_NOUVELLE,
  CHEMIN_RECETTES,
  libelleTaux,
} from "./logique";
import styles from "./Recettes.module.css";

function Nombres({
  nombres,
}: {
  nombres: readonly { terme: string; valeur: number; precision?: ReactNode }[];
}) {
  return (
    <dl className={styles.nombres}>
      {nombres.map(({ terme, valeur, precision }) => (
        <div key={terme}>
          <dt>{terme}</dt>
          <dd className={styles.grand}>
            <Montant valeur={valeur} />
          </dd>
          {precision ? <dd className={styles.precision}>{precision}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function Section({
  id,
  titre,
  children,
}: {
  id: string;
  titre: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={budget.section}>
      <Titre niveau={2} taille="s" id={id}>
        {titre}
      </Titre>
      {children}
    </section>
  );
}

function Alerte({
  marque,
  ton = "jaune",
  children,
}: {
  marque: string;
  ton?: "jaune" | "corail";
  children: ReactNode;
}) {
  return (
    <li className={budget.fiche}>
      <div>
        <Marque ton={ton} signe="attention">
          {marque}
        </Marque>
      </div>
      {children}
    </li>
  );
}

function Alertes({
  alertes,
  gereRecettes,
}: {
  alertes: TableauDeBord["alertes"];
  gereRecettes: boolean;
}) {
  if (!aDesAlertes(alertes)) return null;
  const {
    lignesDepassees,
    depensesEnAttente,
    recettesEnAttente,
    versementsSponsorsEnAttente,
    payeesPuisAnnulees,
  } = alertes;
  return (
    <Section id="titre-alertes" titre="À surveiller">
      <ul className={budget.liste}>
        {lignesDepassees.map((ligne) => (
          <Alerte key={ligne.ligneId} marque="Ligne dépassée" ton="corail">
            <Link
              href={`/admin/finances/commissions/${ligne.commission}`}
              className={budget.lien}
            >
              {ligne.commissionNom}, {ligne.libelle}
            </Link>
            <p>
              Dépassement de <Montant valeur={ligne.depassementFcfa} />
            </p>
          </Alerte>
        ))}
        {depensesEnAttente.nombre > 0 ? (
          <Alerte marque="Approbation attendue">
            <Link href="/admin/finances/depenses" className={budget.lien}>
              {accorder(
                depensesEnAttente.nombre,
                "dépense en attente d’approbation",
                "dépenses en attente d’approbation",
              )}
            </Link>
            <p>
              <Montant valeur={depensesEnAttente.totalFcfa} />
            </p>
          </Alerte>
        ) : null}
        {recettesEnAttente.nombre > 0 ? (
          <Alerte marque="Validation attendue">
            <Link
              href={`${CHEMIN_RECETTES}?statut=EN_ATTENTE`}
              className={budget.lien}
            >
              {accorder(
                recettesEnAttente.nombre,
                "recette à valider",
                "recettes à valider",
              )}
            </Link>
            <p>
              <Montant valeur={recettesEnAttente.totalFcfa} />, pas encore dans
              les recettes réalisées.
            </p>
          </Alerte>
        ) : null}
        {versementsSponsorsEnAttente.nombre > 0 ? (
          <Alerte marque="Validation attendue">
            <p>
              {accorder(
                versementsSponsorsEnAttente.nombre,
                "versement de sponsor à valider",
                "versements de sponsors à valider",
              )}
              , pas encore dans les recettes réalisées.
            </p>
          </Alerte>
        ) : null}
        {payeesPuisAnnulees.depenses.map((depense) => (
          <Alerte key={depense.depenseId} marque="Payée puis annulée" ton="corail">
            <Link
              href={`/admin/finances/depenses/${depense.depenseId}`}
              className={budget.lien}
            >
              {depense.libelle}
            </Link>
            <p>
              {depense.commissionNom}. Payée le {formatJour(depense.payeeLe)},
              annulée le {formatJour(depense.annuleeLe)}.
            </p>
            <dl className={styles.faits}>
              {[
                ["Montant", depense.montantFcfa],
                ["Remboursé", depense.rembourseFcfa],
                ["Reste à récupérer", depense.resteARembourserFcfa],
              ].map(([terme, valeur]) => (
                <div key={terme}>
                  <dt>{terme}{"\u00A0"}:</dt>
                  <dd>
                    <Montant valeur={valeur as number} />
                  </dd>
                </div>
              ))}
            </dl>
            {gereRecettes ? (
              <Link
                href={`${CHEMIN_NOUVELLE}?depense=${depense.depenseId}`}
                className={budget.lien}
              >
                Saisir le remboursement
              </Link>
            ) : null}
          </Alerte>
        ))}
      </ul>
    </Section>
  );
}

export function VueEnsemble({
  tableau,
  gereRecettes,
}: {
  tableau: TableauDeBord;
  gereRecettes: boolean;
}) {
  const { recettes, depenses, soldes, alertes, dernierArrete } = tableau;
  return (
    <>
      {dernierArrete ? (
        <div>
          <p>{mentionArrete(tableau)}</p>
          <Link href="/admin/finances/rapports/arretes" className={budget.lien}>
            Voir les arrêtés
          </Link>
        </div>
      ) : null}
      <Alertes alertes={alertes} gereRecettes={gereRecettes} />
      <Section id="titre-soldes" titre="Soldes">
        <Nombres
          nombres={[
            {
              terme: "Solde réalisé",
              valeur: soldes.realiseFcfa,
              precision: "Recettes réalisées moins dépenses payées.",
            },
            {
              terme: "Solde après engagements",
              valeur: soldes.apresEngagementsFcfa,
              precision: "Après paiement de tout ce qui est engagé.",
            },
            {
              terme: "Solde prévisionnel",
              valeur: soldes.previsionnelFcfa,
              precision: "Recettes prévues moins dépenses prévues.",
            },
          ]}
        />
      </Section>
      <Section id="titre-recettes" titre="Recettes">
        <Nombres
          nombres={[
            { terme: "Recettes prévues", valeur: recettes.prevuFcfa },
            {
              terme: "Recettes réalisées",
              valeur: recettes.totalFcfa,
              precision: `Taux de réalisation\u00A0: ${libelleTaux(recettes.tauxRealisation)}`,
            },
          ]}
        />
      </Section>
      <Section id="titre-depenses" titre="Dépenses">
        <Nombres
          nombres={[
            { terme: "Dépenses prévues", valeur: depenses.prevuFcfa },
            {
              terme: "Dépenses engagées",
              valeur: depenses.engageFcfa,
              precision: `Taux d’engagement (engagé sur prévu)\u00A0: ${libelleTaux(depenses.tauxEngagement)}`,
            },
            {
              terme: "Dépenses payées",
              valeur: depenses.payeFcfa,
              precision: `Taux d’exécution (payé sur prévu)\u00A0: ${libelleTaux(depenses.tauxExecution)}`,
            },
            { terme: "Reste sur le prévu", valeur: depenses.resteFcfa },
          ]}
        />
        {depenses.annuleFcfa > 0 ? (
          <p className={budget.note}>
            Dépenses annulées, hors totaux{"\u00A0"}:{" "}
            <Montant valeur={depenses.annuleFcfa} />
          </p>
        ) : null}
      </Section>
    </>
  );
}
