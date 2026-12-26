import type { Metadata } from "next";
import Link from "next/link";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Montant } from "@/components/admin/Valeurs";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { lienDepense } from "@/components/admin/finances/depenses/logique";
import { MarqueDepense } from "@/components/admin/finances/etat";
import { formatJour, mentionArrete } from "@/components/admin/finances/rapports/presentation";
import { SousNavigationRapports } from "@/components/admin/finances/rapports/SousNavigation";
import { TableauMontants } from "@/components/admin/finances/rapports/TableauMontants";
import { Chiffres } from "@/components/admin/finances/tresorerie/Chiffres";
import {
  etatDepenseSituation,
  quatreChiffres,
  repartir,
} from "@/components/admin/finances/tresorerie/situation";
import styles from "@/components/admin/finances/tresorerie/Tresorerie.module.css";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { lireSituationCommissions } from "@/server/budget/actions/rapports";

type Situation = Extract<Awaited<ReturnType<typeof lireSituationCommissions>>, { ok: true }>;
type Ligne = Situation["commissions"][number]["lignes"][number];

const TITRE = "Situation par commission";

export const metadata: Metadata = { title: TITRE };

const lienCommission = (id: string) => `/admin/finances/commissions/${encodeURIComponent(id)}`;

const cellules = (montants: Parameters<typeof quatreChiffres>[0]) =>
  quatreChiffres(montants).map(({ valeur }) => ({ montantFcfa: valeur }));

/** Les dépenses d’une ligne, repliées sous elle. */
function Depenses({ ligne }: { ligne: Ligne }) {
  if (ligne.depenses.length === 0) {
    return <p className={budget.note}>Aucune dépense sur cette ligne.</p>;
  }
  return (
    <details className={styles.depenses}>
      <summary>
        Voir {accorder(ligne.depenses.length, "dépense")}
        <span className="lecteur-seul"> de la ligne {ligne.libelle}</span>
      </summary>
      <ul role="list">
        {ligne.depenses.map((depense) => (
          <li key={depense.id}>
            <Link href={lienDepense(depense.id)} className={budget.lien}>
              {depense.libelle}
            </Link>
            <span>{formatJour(depense.date)}</span>
            {depense.annulee ? (
              <s>
                <span className="lecteur-seul">Montant annulé{"\u00A0"}: </span>
                <Montant valeur={depense.montantFcfa} />
              </s>
            ) : (
              <Montant valeur={depense.montantFcfa} />
            )}
            <MarqueDepense etat={etatDepenseSituation(depense)} />
            {depense.rembourseFcfa > 0 ? (
              <span>
                Remboursé{"\u00A0"}: <Montant valeur={depense.rembourseFcfa} />. La dépense
                compte dans le payé.
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function PageSituationCommissions() {
  await exigerCompte();
  const { total, commissions, ...arrete } = exigerResultat(await lireSituationCommissions());
  const { avecBudget, sansBudget } = repartir(commissions);

  return (
    <>
      <EnTetePage
        titre={TITRE}
        description="Prévu, engagé, payé et reste, avec les dépenses de chaque ligne. Le reste est le prévu moins l’engagé."
      />
      <SousNavigationRapports courant="commissions" />
      {avecBudget.length === 0 ? (
        <EtatVide
          titre="Aucune ligne de budget pour l’instant"
          actions={
            <Capsule href="/admin/finances" couleur="lilas" taille="s">
              Voir le budget
            </Capsule>
          }
        >
          La situation apparaît dès qu’une commission a une ligne de budget.
        </EtatVide>
      ) : (
        <div className={budget.page}>
          <section aria-labelledby="titre-total" className={budget.section}>
            <Titre niveau={2} taille="s" id="titre-total">
              Toutes les commissions
            </Titre>
            <Chiffres fort chiffres={quatreChiffres(total)} />
            {total.enAttenteValidationFcfa > 0 ? (
              <Texte>
                Dans l’engagé, en attente d’approbation{"\u00A0"}:{" "}
                <Montant valeur={total.enAttenteValidationFcfa} />
              </Texte>
            ) : null}
            <Texte>{mentionArrete(arrete)}</Texte>
          </section>

          <section aria-labelledby="titre-detail" className={budget.section}>
            <Titre niveau={2} taille="s" id="titre-detail">
              Ligne par ligne
            </Titre>
            <TableauMontants
              titreId="titre-detail"
              colonnes={["Commission et ligne", "Prévu", "Engagé", "Payé", "Reste"]}
              groupes={avecBudget.map((commission) => ({
                cle: commission.commission,
                libelle: commission.nom,
                href: lienCommission(commission.commission),
                cellules: cellules(commission),
                lignes: commission.lignes.map((ligne) => ({
                  cle: ligne.id,
                  libelle: ligne.libelle,
                  alerte: ligne.resteFcfa < 0 ? "Dépassement" : undefined,
                  cellules: cellules(ligne),
                  complement: <Depenses ligne={ligne} />,
                })),
              }))}
              total={{ cle: "total", libelle: "Total des commissions", cellules: cellules(total) }}
            />
          </section>

          {sansBudget.length > 0 ? (
            <section aria-labelledby="titre-sans-budget" className={budget.section}>
              <Titre niveau={2} taille="s" id="titre-sans-budget">
                Sans budget
              </Titre>
              <ul role="list" className={budget.compacte}>
                {sansBudget.map((commission) => (
                  <li key={commission.commission}>
                    <Link href={lienCommission(commission.commission)} className={budget.lien}>
                      {commission.nom}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
