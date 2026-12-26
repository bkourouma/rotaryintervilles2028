import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder, formatDateHeure } from "@/components/admin/format";
import { estAdministrateur, exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring } from "@/components/admin/sponsors/acces";
import styles from "@/components/admin/sponsors/bord/Bord.module.css";
import {
  fusionnerActivites,
  libelleGenres,
  libellePourcentage,
} from "@/components/admin/sponsors/bord/logique";
import {
  CHEMIN_A_FAIRE,
  CHEMIN_ETAPES,
  CHEMIN_NOUVELLE_ENTREPRISE,
  CHEMIN_REGLAGES_SPONSORS,
  lienEntreprise,
} from "@/components/admin/sponsors/chemins";
import { MarqueEtape } from "@/components/admin/sponsors/entreprises/MarqueEtape";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { Montant } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import {
  lireIndicateurSponsoring,
  lireTableauSponsoring,
} from "@/server/sponsors/actions/tableau";

export const metadata: Metadata = { title: "Sponsors" };

/** Compte non habilité : deux nombres, ni nom ni montant. */
async function VueIndicateur() {
  const { nombreConfirmes, pourcentageObjectif } = exigerResultat(
    await lireIndicateurSponsoring(),
  );
  return (
    <>
      <EnTetePage titre="Sponsors" description="Où en est la recherche de sponsors." />
      <BandeauResultat />
      <div className={styles.page}>
        <dl className={styles.chiffres}>
          <div>
            <dt>Sponsors confirmés</dt>
            <dd>{nombreConfirmes}</dd>
          </div>
          <div>
            <dt>Objectif</dt>
            <dd>{libellePourcentage(pourcentageObjectif)}</dd>
          </div>
        </dl>
        <Texte>
          Le détail des entreprises et des montants est réservé aux administrateurs et aux
          comptes habilités « sponsoring ».
        </Texte>
      </div>
    </>
  );
}

export default async function PageSponsors() {
  const { compte, habilite } = await exigerAccesSponsoring();
  if (!habilite) return <VueIndicateur />;

  const tableau = exigerResultat(await lireTableauSponsoring());
  const { totaux, enNature, relancesDues, contrepartiesEnRetard, activiteRecente } = tableau;
  const administrateur = estAdministrateur(compte);
  const activites = fusionnerActivites(activiteRecente);
  const vide = tableau.parEtape.every(({ nombre }) => nombre === 0);
  const montants = [
    ["Argent reçu, toutes les entreprises", totaux.encaisseTotalFcfa],
    ["Promis par les entreprises confirmées", totaux.promisConfirmesFcfa],
    ["Reçu des entreprises confirmées", totaux.encaisseConfirmesFcfa],
    ["Reste à recevoir des entreprises confirmées", totaux.resteAEncaisserConfirmesFcfa],
    ["Reçu au-delà de la promesse (confirmées)", totaux.tropPercuConfirmesFcfa],
    ["Saisi, en attente de validation", totaux.enAttenteValidationTotalFcfa],
  ] as const;

  return (
    <>
      <EnTetePage titre="Sponsors" description="Démarchage, argent reçu et suivis en retard." />
      <SousNavigationSponsors courant="bord" administrateur={administrateur} />
      <BandeauResultat />
      <div className={styles.page}>
        {vide ? null : (
        <section aria-labelledby="titre-suivre" className={styles.enRetard}>
          <Titre niveau={2} taille="s" id="titre-suivre">
            En retard
          </Titre>
          <dl className={styles.chiffres}>
            <div>
              <dt>Relances à faire</dt>
              <dd>{relancesDues.length}</dd>
            </div>
            <div>
              <dt>Contreparties en retard</dt>
              <dd>{contrepartiesEnRetard.length}</dd>
            </div>
          </dl>
          <div className={styles.commandes}>
            <Capsule href={CHEMIN_A_FAIRE} couleur="lilas" taille="s">
              Voir ce qui est à faire
            </Capsule>
          </div>
        </section>
        )}

        {vide ? (
          <EtatVide
            titre="Aucune entreprise"
            actions={<Capsule href={CHEMIN_NOUVELLE_ENTREPRISE}>Ajouter une entreprise</Capsule>}
          >
            Les chiffres apparaîtront dès la première entreprise enregistrée.
          </EtatVide>
        ) : null}

        <section aria-labelledby="titre-argent" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-argent">
            Argent
          </Titre>
          <dl className={styles.chiffres}>
            {montants.map(([libelle, valeur]) => (
              <div key={libelle}>
                <dt>{libelle}</dt>
                <dd>
                  <Montant valeur={valeur} />
                </dd>
              </div>
            ))}
          </dl>
          <Texte>
            Apports en nature des entreprises confirmées, à part de l’argent&nbsp;:{" "}
            {accorder(enNature.nombre, "apport", "apports")}, valeur estimée{" "}
            <Montant valeur={enNature.valeurEstimeeFcfa} />.
          </Texte>
        </section>

        <section aria-labelledby="titre-objectif" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-objectif">
            Objectif
          </Titre>
          {tableau.objectifFcfa === null ? (
            <Texte>{libellePourcentage(null)}</Texte>
          ) : (
            <>
              <Texte>
                Objectif&nbsp;: <Montant valeur={tableau.objectifFcfa} />.{" "}
                {libellePourcentage(tableau.pourcentageObjectif)}, d’après l’argent reçu.
              </Texte>
              <progress
                className={styles.jauge}
                max={100}
                value={Math.min(tableau.pourcentageObjectif ?? 0, 100)}
                aria-label="Part de l’objectif atteinte"
              />
            </>
          )}
          {administrateur ? (
            <Link href={CHEMIN_REGLAGES_SPONSORS} className={styles.lien}>
              Régler l’objectif
            </Link>
          ) : null}
        </section>

        <section aria-labelledby="titre-etapes" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-etapes">
            Entreprises par étape
          </Titre>
          <dl className={styles.chiffres}>
            {tableau.parEtape.map(({ etape, nombre }) => (
              <div key={etape}>
                <dt>
                  <MarqueEtape etape={etape} />
                </dt>
                <dd>{nombre}</dd>
              </div>
            ))}
          </dl>
          <Link href={CHEMIN_ETAPES} className={styles.lien}>
            Voir le tableau par étape
          </Link>
        </section>

        <section aria-labelledby="titre-activite" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-activite">
            Activité récente
          </Titre>
          {activites.length === 0 ? (
            <Texte>Rien pour l’instant.</Texte>
          ) : (
            <ol className={styles.journal}>
              {activites.map((activite) => (
                <li key={`${activite.entreprise.id}-${activite.auteur}`}>
                  <Link href={lienEntreprise(activite.entreprise.id)} className={styles.lien}>
                    {activite.entreprise.raisonSociale}
                  </Link>
                  <p>
                    {libelleGenres(activite.genres)} par {activite.auteur}, le{" "}
                    <time dateTime={activite.le}>{formatDateHeure(new Date(activite.le))}</time>.
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
