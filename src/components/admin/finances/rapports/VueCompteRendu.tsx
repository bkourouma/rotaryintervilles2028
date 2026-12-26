// Le compte rendu financier, courant ou arrêté. Tous les montants viennent du serveur.
import type { ReactNode } from "react";

import { Montant } from "@/components/admin/Valeurs";
import { Titre } from "@/components/ui/Titre";
import type { CompteRendu } from "@/server/budget/calcul/compte-rendu";

import impression from "./Impression.module.css";
import {
  detailParEntreprise,
  groupesASuivre,
  groupesDepenses,
  groupesHorsTresorerie,
  groupesRecettes,
  libellePeriode,
  payeAvecRemboursement,
  totalASuivre,
  totalDepenses,
  totalRecettes,
} from "./presentation";
import { TableauMontants } from "./TableauMontants";
import styles from "./VueCompteRendu.module.css";

function Section({
  id,
  titre,
  intro,
  children,
}: {
  id: string;
  titre: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={styles.section}>
      <div className={styles.tete}>
        <Titre niveau={2} taille="m" id={id}>
          {titre}
        </Titre>
        {intro ? <p className={styles.note}>{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Du total des recettes au résultat : chaque nombre est un champ du serveur. */
function Resultat({ compteRendu }: { compteRendu: CompteRendu }) {
  const { recettes, depenses, resultat } = compteRendu;
  const etapes = [
    { terme: "Recettes réalisées", valeur: recettes.totalFcfa },
    { terme: "Moins les dépenses payées", valeur: depenses.total.payeFcfa },
    { terme: "Résultat réalisé", valeur: resultat.realiseFcfa, solde: true },
    { terme: "Moins l’engagé qui reste à payer", valeur: depenses.total.resteAPayerFcfa },
    { terme: "Résultat après engagements", valeur: resultat.apresEngagementsFcfa, solde: true },
  ];
  return (
    <dl className={styles.resultat}>
      {etapes.map(({ terme, valeur, solde }) => (
        <div key={terme} className={solde ? styles.solde : undefined}>
          <dt>{terme}</dt>
          <dd>
            <Montant valeur={valeur} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function VueCompteRendu({ compteRendu }: { compteRendu: CompteRendu }) {
  const { depenses, payeesPuisAnnulees } = compteRendu;
  const { enAttenteValidationFcfa, annuleFcfa } = depenses.total;

  return (
    <div className={`${impression.feuille} ${styles.vue}`}>
      <Section
        id="compte-rendu-resultat"
        titre="Résultat"
        intro={
          <>
            {libellePeriode(compteRendu)}
            {detailParEntreprise(compteRendu)
              ? " Ce document nomme des entreprises\u00A0: ce détail est réservé aux administrateurs et aux comptes habilités «\u00A0sponsoring\u00A0»."
              : null}
          </>
        }
      >
        <Resultat compteRendu={compteRendu} />
      </Section>

      <Section id="compte-rendu-recettes" titre="Recettes">
        <TableauMontants
          titreId="compte-rendu-recettes"
          colonnes={["Catégorie", "Prévu", "Réalisé", "Taux"]}
          groupes={groupesRecettes(compteRendu)}
          total={totalRecettes(compteRendu)}
        />
      </Section>

      <Section
        id="compte-rendu-depenses"
        titre="Dépenses"
        intro={
          depenses.commissions.length > 0
            ? "Le reste est le prévu moins l’engagé."
            : "Aucune ligne de budget n’est enregistrée."
        }
      >
        {depenses.commissions.length > 0 ? (
          <TableauMontants
            titreId="compte-rendu-depenses"
            colonnes={["Commission et ligne", "Prévu", "Engagé", "Payé", "Reste"]}
            groupes={groupesDepenses(compteRendu)}
            total={totalDepenses(compteRendu)}
          />
        ) : null}
        {enAttenteValidationFcfa > 0 ? (
          <p className={styles.note}>
            Dans l’engagé, en attente d’approbation{"\u00A0"}:{" "}
            <Montant valeur={enAttenteValidationFcfa} />
          </p>
        ) : null}
        {annuleFcfa > 0 ? (
          <p className={styles.note}>
            Dépenses annulées, hors de l’engagé{"\u00A0"}: <Montant valeur={annuleFcfa} />
          </p>
        ) : null}
        {payeAvecRemboursement(compteRendu) ? (
          <p className={styles.note}>
            Une dépense payée, puis annulée et remboursée, compte dans le payé{"\u00A0"}; son
            remboursement compte dans les recettes.
          </p>
        ) : null}
        {payeesPuisAnnulees.depenses.length > 0 ? (
          <div className={styles.sousSection}>
            <div className={styles.tete}>
              <Titre niveau={3} taille="s" id="compte-rendu-a-suivre">
                Payées puis annulées
              </Titre>
              <p className={styles.note}>Remboursements à suivre.</p>
            </div>
            <TableauMontants
              titreId="compte-rendu-a-suivre"
              colonnes={["Dépense", "Montant", "Remboursé", "À récupérer"]}
              groupes={groupesASuivre(compteRendu)}
              total={totalASuivre(compteRendu)}
            />
          </div>
        ) : null}
      </Section>

      <Section
        id="compte-rendu-hors-tresorerie"
        titre="Hors trésorerie"
        intro="Ces sommes ne comptent ni dans les recettes ni dans le résultat."
      >
        <TableauMontants
          titreId="compte-rendu-hors-tresorerie"
          colonnes={["Nature", "Montant"]}
          groupes={groupesHorsTresorerie(compteRendu)}
        />
      </Section>
    </div>
  );
}
