import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { Attente } from "@/components/admin/Attente";
import {
  BarreDocuments,
  EffacerRechercheDocuments,
} from "@/components/admin/documents/bibliotheque/BarreDocuments";
import {
  lienEmplacement,
  repartirEspaces,
} from "@/components/admin/documents/bibliotheque/arbre";
import styles from "@/components/admin/documents/bibliotheque/Bibliotheque.module.css";
import {
  auteursDe,
  criteresMoteur,
  espacesProposes,
  filtrerVisibilite,
  filtresConserves,
  lienBibliotheque,
  lireFiltres,
  paginerEnMemoire,
  toutLire,
} from "@/components/admin/documents/bibliotheque/filtres";
import { ListeDocuments } from "@/components/admin/documents/bibliotheque/ListeDocuments";
import {
  COOKIE_RECHERCHE_DOCUMENTS,
  lireRecherche,
} from "@/components/admin/documents/bibliotheque/memoire";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { Depliant } from "@/components/admin/documents/partage/Depliant";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import type { ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import {
  espacesDocuments,
  rechercherDocuments,
} from "@/server/documents/actions/lectures";
import { ESPACE_COMMUN } from "@/server/documents/constantes";

export const metadata: Metadata = { title: "Documents" };

/** Tous les documents visibles qui répondent aux critères (le moteur en rend 100 à la fois). */
function lireDocuments(criteres: Record<string, unknown> = {}) {
  return toutLire(async (page) =>
    exigerResultat(
      await rechercherDocuments({ ...criteres, page, parPage: 100 }),
    ),
  );
}

export default async function PageDocuments({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const { acteur } = await exigerCompte();
  const filtres = lireFiltres(await searchParams);
  const conserves = filtresConserves(filtres);
  const terme = lireRecherche(
    (await cookies()).get(COOKIE_RECHERCHE_DOCUMENTS)?.value,
    acteur,
  );
  const criteres = Boolean(terme) || Object.keys(conserves).length > 0;

  const { espaces } = exigerResultat(await espacesDocuments());
  const tous = await lireDocuments();
  const trouves = criteres
    ? filtrerVisibilite(
        await lireDocuments(criteresMoteur(filtres, terme)),
        filtres.visibilite,
      )
    : tous;
  const liste = paginerEnMemoire(trouves, filtres.page);
  const { enTuiles, sansDocument } = repartirEspaces(espaces);
  const tuiles = (lesquels: typeof espaces) => (
    <ul className={styles.tuiles}>
      {lesquels.map((espace) => (
        <li key={espace.commission ?? ESPACE_COMMUN}>
          <Link
            href={lienEmplacement(espace.commission ?? ESPACE_COMMUN)}
            className={styles.tuile}
          >
            <span>{espace.nom}</span>
            <span className={styles.compte}>
              {accorder(espace.documents, "document")}
            </span>
            <Attente />
          </Link>
        </li>
      ))}
    </ul>
  );

  const deposer = espaces.some((espace) => espace.droits.deposer) ? (
    <Capsule href="/admin/documents/deposer">Déposer un document</Capsule>
  ) : null;

  return (
    <>
      <EnTetePage
        titre="Documents"
        description="Bibliothèque privée du comité : rien n’est publié sur le site."
      >
        {deposer}
        <Capsule href="/admin/documents/corbeille" couleur="lilas">
          Corbeille
        </Capsule>
      </EnTetePage>
      <BandeauResultat />
      <BarreDocuments
        terme={terme}
        conserves={conserves}
        espaces={espacesProposes(espaces, tous)}
        auteurs={auteursDe(tous)}
      />

      {criteres ? null : (
        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Espaces
          </Titre>
          {tuiles(enTuiles)}
          {sansDocument.length > 0 ? (
            <div className={styles.commandes}>
              <Depliant
                ancre="autres-espaces"
                libelle={`Autres espaces (${sansDocument.length} sans document)`}
                panneau={styles.replies}
              >
                {tuiles(sansDocument)}
              </Depliant>
            </div>
          ) : null}
        </section>
      )}

      {liste.total > 0 ? (
        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            {criteres ? accorder(liste.total, "résultat") : "Documents récents"}
          </Titre>
          <ListeDocuments documents={liste.elements} />
          <Pagination
            page={liste.page}
            pages={liste.pages}
            lien={(page) => lienBibliotheque(conserves, page)}
          />
        </section>
      ) : criteres ? (
        <EtatVide
          titre="Aucun document ne correspond"
          actions={
            <>
              {terme ? (
                <EffacerRechercheDocuments conserves={conserves} />
              ) : null}
              {Object.keys(conserves).length > 0 ? (
                <Capsule
                  href={lienBibliotheque()}
                  couleur="lilas"
                  icone="croix"
                >
                  Retirer les filtres
                </Capsule>
              ) : null}
            </>
          }
        >
          Essayez un mot plus court ou élargissez les filtres.
        </EtatVide>
      ) : (
        <EtatVide
          titre="Aucun document pour le moment"
          actions={deposer ?? undefined}
        >
          Les comptes rendus, devis et supports déposés par le comité
          apparaîtront ici.
        </EtatVide>
      )}
    </>
  );
}
