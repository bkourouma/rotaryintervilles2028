import type { Metadata } from "next";
import Link from "next/link";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import styles from "@/components/admin/projet/reunions/Reunions.module.css";
import {
  entreeListe,
  lireFiltresReunions,
  PLENIERE,
} from "@/components/admin/projet/reunions/saisies";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { accorder, jourAvecSemaine } from "@/components/admin/projet/socle/formats";
import { MarqueStatutCompteRendu } from "@/components/admin/projet/socle/Marques";
import { construireLien, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { listerComptesRendus } from "@/server/projet/actions/reunions";
import { COMMISSIONS, LIBELLE_PLENIERE, nomCommission } from "@/server/projet/referentiel";

export const metadata: Metadata = { title: "Réunions" };

const CHEMIN = "/admin/projet/reunions";

export default async function PageReunions({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const filtres = lireFiltresReunions(await searchParams);
  const { comptesRendus, commissionsCreables, peutCreerPleniere } = exigerResultat(
    await listerComptesRendus(entreeListe(filtres)),
  );
  const peutCreer = commissionsCreables.length > 0 || peutCreerPleniere;
  const filtre = Boolean(filtres.filtre || filtres.statut);
  const nouveau = <Capsule href={`${CHEMIN}/nouveau`}>Nouveau compte rendu</Capsule>;

  return (
    <>
      <EnTetePage
        titre="Réunions"
        description={accorder(comptesRendus.total, "compte rendu", "comptes rendus")}
      >
        {peutCreer && comptesRendus.total > 0 ? nouveau : null}
      </EnTetePage>
      <BandeauProjet />
      <form method="get" action={CHEMIN} className={styles.filtres}>
        <ListeDeroulante
          name="filtre"
          label="Commission"
          invite="Toutes"
          defaultValue={filtres.filtre}
          options={[
            { valeur: PLENIERE, libelle: LIBELLE_PLENIERE },
            ...COMMISSIONS.map((c) => ({ valeur: c.id, libelle: c.nom })),
          ]}
        />
        <ListeDeroulante
          name="statut"
          label="Statut"
          invite="Tous"
          defaultValue={filtres.statut}
          options={[
            { valeur: "BROUILLON", libelle: "Brouillon" },
            { valeur: "VALIDE", libelle: "Publié" },
          ]}
        />
        <Capsule type="submit" couleur="lilas">
          Filtrer
        </Capsule>
      </form>

      {comptesRendus.elements.length === 0 ? (
        filtre || comptesRendus.total > 0 ? (
          <EtatVide
            titre="Aucun compte rendu trouvé"
            actions={
              <Capsule href={CHEMIN} couleur="lilas">
                Voir tous les comptes rendus
              </Capsule>
            }
          >
            Aucun compte rendu ne correspond à ces critères.
          </EtatVide>
        ) : (
          <EtatVide titre="Aucun compte rendu" actions={peutCreer ? nouveau : undefined}>
            Les comptes rendus des réunions de vos commissions et les plénières publiées
            apparaîtront ici.
          </EtatVide>
        )
      ) : (
        <ul className={styles.liste}>
          {comptesRendus.elements.map((c) => (
            <li key={c.id} className={styles.carte}>
              <h2>
                <Link href={`${CHEMIN}/${c.id}`} className={styles.lien} prefetch={false}>
                  {c.titre}
                </Link>
              </h2>
              <div className={styles.marques}>
                <MarqueStatutCompteRendu statut={c.statut} />
              </div>
              <p>
                <time dateTime={c.date}>{jourAvecSemaine(c.date)}</time>,{" "}
                {c.commission ? nomCommission(c.commission) : LIBELLE_PLENIERE}
              </p>
              <p>
                {accorder(c.nombreDecisions, "décision")}, {accorder(c.nombreActions, "action")}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={comptesRendus.page}
        pages={comptesRendus.pages}
        lien={(page) =>
          construireLien(CHEMIN, { filtre: filtres.filtre, statut: filtres.statut, page })
        }
      />
    </>
  );
}
