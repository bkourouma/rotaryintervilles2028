import type { Metadata } from "next";

import {
  soumettrePurge,
  soumettreRestauration,
} from "@/components/admin/documents/fiche/actions";
import {
  CHEMIN_CORBEILLE,
  CHEMIN_DOCUMENTS,
  delaisCorbeille,
  textePurge,
  texteRestauration,
} from "@/components/admin/documents/fiche/affichage";
import { Case } from "@/components/admin/documents/fiche/Champs";
import styles from "@/components/admin/documents/fiche/Fiche.module.css";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { formatDate } from "@/components/admin/format";
import { estAdministrateur, exigerCompte } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import {
  construireLien,
  lirePage,
  type ParametresUrl,
} from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { corbeilleDocuments } from "@/server/documents/actions/lectures";
import { JOURS_CORBEILLE } from "@/server/documents/constantes";

export const metadata: Metadata = { title: "Corbeille des documents" };

export default async function PageCorbeille({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const administrateur = estAdministrateur(await exigerCompte());
  const liste = await lireListe(lirePage(await searchParams), (page) =>
    corbeilleDocuments({ page, parPage: 10 }),
  );
  const lien = (page: number) => construireLien(CHEMIN_CORBEILLE, { page });
  const retour = lien(liste.page);

  return (
    <>
      <EnTetePage
        titre="Corbeille"
        description={`Un document mis à la corbeille reste restaurable ${JOURS_CORBEILLE} jours.`}
        parent={{ href: CHEMIN_DOCUMENTS, libelle: "Documents" }}
      />
      <BandeauResultat />
      {liste.total === 0 ? (
        <EtatVide
          titre="La corbeille est vide"
          actions={<Capsule href={CHEMIN_DOCUMENTS}>Bibliothèque</Capsule>}
        >
          Les documents que vous pouvez restaurer apparaissent ici.
        </EtatVide>
      ) : (
        <div className={styles.page}>
          <ul role="list" className={styles.liste}>
            {liste.elements.map((document) => {
              const delais = delaisCorbeille(
                { ...document, purger: document.droits.purger },
                administrateur,
              );
              return (
                <li key={document.id} className={styles.fiche}>
                  <Titre niveau={2} taille="s">
                    {document.titre}
                  </Titre>
                  <Texte serre>{document.espace.nom}</Texte>
                  <Texte serre>
                    Mis à la corbeille le {formatDate(document.supprimeLe)}
                    {document.supprimePar
                      ? ` par ${document.supprimePar.nom}`
                      : ""}
                  </Texte>
                  <Texte serre>{delais.restauration}</Texte>
                  {delais.purge ? <Texte serre>{delais.purge}</Texte> : null}
                  {document.droits.restaurer ? (
                    <ConfirmationAction
                      ancre={`restaurer-${document.id}`}
                      groupe="corbeille"
                      libelle="Restaurer"
                      precision={document.titre}
                      action={soumettreRestauration}
                      retour={retour}
                      champs={{ id: document.id }}
                      envoyer="Confirmer la restauration"
                      enCours="Restauration…"
                    >
                      <Texte serre>{texteRestauration()}</Texte>
                    </ConfirmationAction>
                  ) : null}
                  {document.droits.purger ? (
                    <ConfirmationAction
                      ancre={`purger-${document.id}`}
                      groupe="corbeille"
                      libelle="Supprimer définitivement"
                      precision={document.titre}
                      couleurLibelle="lilas"
                      couleur="corail"
                      action={soumettrePurge}
                      retour={retour}
                      champs={{ id: document.id }}
                      envoyer="Supprimer pour toujours"
                      enCours="Suppression…"
                    >
                      <div className={styles.champs}>
                        <Texte serre>{textePurge(document.titre)}</Texte>
                        <Case
                          nom="irreversible"
                          libelle={
                            "Je confirme\u00A0: cette suppression est irréversible."
                          }
                          requis
                        />
                      </div>
                    </ConfirmationAction>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <Pagination page={liste.page} pages={liste.pages} lien={lien} />
        </div>
      )}
    </>
  );
}
