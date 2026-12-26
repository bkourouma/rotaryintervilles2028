import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { apostrophes } from "@/components/admin/format";
import { exigerCompte, sessionRefusee } from "@/components/admin/garde";
import { type ParametresUrl, CONNEXION_EXPIREE } from "@/components/admin/url";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { mentionArrete } from "@/components/admin/finances/rapports/presentation";
import { TableauMontants } from "@/components/admin/finances/rapports/TableauMontants";
import { Chiffres } from "@/components/admin/finances/tresorerie/Chiffres";
import { Graphique } from "@/components/admin/finances/tresorerie/Graphique";
import {
  barres,
  CHEMIN_TRESORERIE,
  COLONNES_TRESORERIE,
  groupesTresorerie,
  libellePeriodeMois,
  lirePeriode,
  sansOperation,
  totalTresorerie,
} from "@/components/admin/finances/tresorerie/logique";
import styles from "@/components/admin/finances/tresorerie/Tresorerie.module.css";
import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";
import { Champ } from "@/components/ui/Champ";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { lireTresorerie } from "@/server/budget/actions/rapports";

export const metadata: Metadata = { title: "Trésorerie" };

export default async function PageTresorerie({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const periode = lirePeriode(await searchParams);
  const choisie = Boolean(periode.du || periode.au);
  const lue = await lireTresorerie(periode);
  if (!lue.ok && sessionRefusee(lue)) redirect(CONNEXION_EXPIREE);

  const vide = lue.ok && !choisie && sansOperation(lue);

  return (
    <>
      <EnTetePage
        titre="Trésorerie"
        description={
          lue.ok && !vide
            ? `Encaissements et décaissements, mois par mois. ${libellePeriodeMois(lue)}`
            : "Encaissements et décaissements, mois par mois."
        }
      />
      {vide ? (
        <EtatVide
          titre="Aucune opération pour l’instant"
          actions={
            <Capsule href="/admin/finances" couleur="lilas" taille="s">
              Voir le budget
            </Capsule>
          }
        >
          La trésorerie se remplit avec les paiements confirmés, les recettes validées et les
          dépenses payées.
        </EtatVide>
      ) : (
        <div className={budget.page}>
          <form
            key={`${periode.du}/${periode.au}`}
            action={CHEMIN_TRESORERIE}
            method="get"
            className={styles.periode}
          >
            <p id="aide-periode" className={styles.aide}>
              Sans calendrier, écrivez 2026-11.
            </p>
            <Champ
              label="Du mois"
              name="du"
              type="month"
              min="2020-01"
              max="2040-12"
              aria-describedby="aide-periode"
              defaultValue={periode.du || (lue.ok ? lue.du : "")}
            />
            <Champ
              label="Au mois"
              name="au"
              type="month"
              min="2020-01"
              max="2040-12"
              aria-describedby="aide-periode"
              defaultValue={periode.au || (lue.ok ? lue.au : "")}
            />
            <Capsule type="submit" couleur="lilas">
              Afficher la période
            </Capsule>
            {choisie ? (
              <Capsule href={CHEMIN_TRESORERIE} couleur="lilas" icone="croix">
                Période par défaut
              </Capsule>
            ) : null}
          </form>

          {lue.ok ? (
            <>
              <Chiffres
                fort
                chiffres={[
                  { terme: "Solde d’ouverture", valeur: lue.soldeOuvertureFcfa },
                  { terme: "Encaissements", valeur: lue.totalEncaissementsFcfa },
                  { terme: "Décaissements", valeur: lue.totalDecaissementsFcfa },
                  { terme: "Solde en fin de période", valeur: lue.soldeClotureFcfa },
                ]}
              />
              <Texte>{mentionArrete(lue)}</Texte>
              <section aria-labelledby="titre-graphique" className={budget.section}>
                <Titre niveau={2} taille="s" id="titre-graphique">
                  En barres
                </Titre>
                <p className="lecteur-seul">
                  Le graphique reprend les montants du tableau «&nbsp;Détail par mois&nbsp;».
                </p>
                <Graphique mois={barres(lue)} />
              </section>
              <section aria-labelledby="titre-detail" className={budget.section}>
                <Titre niveau={2} taille="s" id="titre-detail">
                  Détail par mois
                </Titre>
                <TableauMontants
                  titreId="titre-detail"
                  colonnes={COLONNES_TRESORERIE}
                  groupes={groupesTresorerie(lue)}
                  total={totalTresorerie(lue)}
                />
              </section>
            </>
          ) : (
            <Bandeau type="erreur" titre="Cette période ne peut pas être affichée">
              {Object.values(lue.erreurs)
                .flat()
                .map((message) => (
                  <p key={message}>{apostrophes(message)}</p>
                ))}
            </Bandeau>
          )}
        </div>
      )}
    </>
  );
}
