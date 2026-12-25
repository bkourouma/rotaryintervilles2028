import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { FichePaiement } from "@/components/admin/FichePaiement";
import { accorder } from "@/components/admin/format";
import { exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import { construireLien, lirePage, type ParametresUrl } from "@/components/admin/url";
import { Singe } from "@/components/site/Illustrations";
import { Capsule } from "@/components/ui/Capsule";
import { listerPaiementsAVerifier } from "@/server/actions/admin";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Paiements à vérifier" };

const CHEMIN = "/admin/paiements";
const PAR_PAGE = 10;

export default async function PagePaiements({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const file = await lireListe(lirePage(parametres), (page) =>
    listerPaiementsAVerifier({ page, parPage: PAR_PAGE }),
  );
  const lien = (page: number) => construireLien(CHEMIN, { page });

  return (
    <>
      <EnTetePage
        titre="Paiements à vérifier"
        description={
          file.total > 0
            ? `${accorder(file.total, "paiement")} à traiter, du plus ancien au plus récent.`
            : undefined
        }
      />
      <BandeauResultat />
      {file.total === 0 ? (
        <EtatVide
          titre="Tout est vérifié"
          illustration={<Singe />}
          actions={
            <>
              <Capsule href="/admin/dossiers">Voir les dossiers</Capsule>
              <Capsule href="/admin/clubs" couleur="lilas">
                Voir les clubs
              </Capsule>
            </>
          }
        >
          Aucun paiement n’attend de décision. Dès qu’un payeur déclare un versement, il apparaît
          ici avec son montant et sa référence.
        </EtatVide>
      ) : (
        <ol role="list" className={styles.file}>
          {file.elements.map((paiement) => (
            <li key={paiement.id}>
              <FichePaiement paiement={paiement} retour={lien(file.page)} />
            </li>
          ))}
        </ol>
      )}
      <Pagination page={file.page} pages={file.pages} lien={lien} />
    </>
  );
}
