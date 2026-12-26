// Contenu d’un espace ou d’un dossier. Les deux pages l’appellent après `exigerCompte()`.
import Link from "next/link";

import { Attente } from "@/components/admin/Attente";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { exigerResultat } from "@/components/admin/garde";
import { lireListe } from "@/components/admin/lecture";
import { Pagination } from "@/components/admin/Pagination";
import {
  construireLien,
  lirePage,
  type ParametresUrl,
} from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import {
  arborescenceDossiers,
  espacesDocuments,
  rechercherDocuments,
} from "@/server/documents/actions/lectures";
import { ESPACE_COMMUN } from "@/server/documents/constantes";
import { peutDeplacerDossier } from "@/server/documents/droits";
import type { ResumeDossier } from "@/server/documents/lectures/dossiers";
import { DOSSIER_RACINE } from "@/server/documents/validation/lectures";
import { profilConnecte } from "@/server/projet/profil";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import {
  cheminDe,
  contenuDeBranche,
  destinations,
  enfantsDe,
  filAriane,
  lienDeposer,
  lienEmplacement,
} from "./arbre";
import styles from "./Bibliotheque.module.css";
import { EspaceFerme } from "./EspaceFerme";
import { FilAriane } from "./FilAriane";
import { PAR_PAGE } from "./filtres";
import { GestionDossiers } from "./GestionDossiers";
import { ListeDocuments } from "./ListeDocuments";

const commissionDe = (espace: string) =>
  espace === ESPACE_COMMUN ? null : espace;

export async function Emplacement({
  espace,
  dossierId,
  parametres,
}: {
  espace: string;
  dossierId?: string;
  parametres: ParametresUrl;
}) {
  const { espaces } = exigerResultat(await espacesDocuments());
  // La liste ne contient que les espaces que ce compte parcourt.
  const courant = espaces.find(
    (e) => (e.commission ?? ESPACE_COMMUN) === espace,
  );
  if (!courant) return <EspaceFerme />;

  const { dossiers } = exigerResultat(await arborescenceDossiers({ espace }));
  const dossier = dossiers.find((d) => d.id === dossierId);
  if (dossierId && !dossier) return <EspaceFerme dossier />;

  const liste = await lireListe(lirePage(parametres), (page) =>
    rechercherDocuments({
      espace,
      dossierId: dossierId ?? DOSSIER_RACINE,
      page,
      parPage: PAR_PAGE,
    }),
  );
  const sousDossiers = enfantsDe(dossiers, dossierId ?? null);
  const vide = sousDossiers.length === 0 && liste.total === 0;

  return (
    <>
      <FilAriane
        miettes={filAriane(
          { id: espace, nom: courant.nom },
          dossierId ? cheminDe(dossiers, dossierId) : [],
        )}
      />
      <EnTetePage titre={dossier?.nom ?? courant.nom}>
        {courant.droits.deposer ? (
          <Capsule href={lienDeposer(espace, dossierId)}>Déposer ici</Capsule>
        ) : null}
      </EnTetePage>
      <BandeauResultat />

      <GestionDossiers
        espace={espace}
        creer={courant.droits.modifierDossiers}
        dossier={
          dossier && {
            ...dossier,
            vide,
            suivent: contenuDeBranche(dossiers, dossier.id),
            destinations: dossier.droits.modifier
              ? await lireDestinations(espaces, espace, dossier, dossiers)
              : [],
          }
        }
      />

      {sousDossiers.length > 0 ? (
        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            Dossiers
          </Titre>
          <ul className={styles.tuiles}>
            {sousDossiers.map((sous) => (
              <li key={sous.id}>
                <Link
                  href={lienEmplacement(espace, sous.id)}
                  className={styles.tuile}
                >
                  <span>{sous.nom}</span>
                  <span className={styles.compte}>
                    {accorder(sous.documents, "document")}
                    {enfantsDe(dossiers, sous.id).length > 0
                      ? `, ${accorder(enfantsDe(dossiers, sous.id).length, "sous-dossier")}`
                      : ""}
                  </span>
                  <Attente />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {vide ? (
        <EtatVide
          titre={dossierId ? "Ce dossier est vide" : "Cet espace est vide"}
          actions={
            courant.droits.deposer ? (
              <Capsule href={lienDeposer(espace, dossierId)}>
                Déposer un document ici
              </Capsule>
            ) : undefined
          }
        >
          Les documents déposés à cet emplacement apparaîtront ici.
        </EtatVide>
      ) : liste.total > 0 ? (
        <section className={styles.section}>
          <Titre niveau={2} taille="s">
            {`Documents (${liste.total})`}
          </Titre>
          <ListeDocuments documents={liste.elements} />
          <Pagination
            page={liste.page}
            pages={liste.pages}
            lien={(page) =>
              construireLien(lienEmplacement(espace, dossierId), { page })
            }
          />
        </section>
      ) : null}
    </>
  );
}

/** Emplacements où ce compte peut ranger le dossier, dans son espace ou un autre. */
async function lireDestinations(
  espaces: readonly { commission: string | null; nom: string }[],
  espace: string,
  dossier: ResumeDossier,
  dossiers: readonly ResumeDossier[],
) {
  const profil = await profilConnecte();
  if (!profil) return [];
  const ouverts = espaces.filter((cible) =>
    peutDeplacerDossier(profil, { commission: commissionDe(espace) }, cible),
  );
  const arbres = await Promise.all(
    ouverts.map(async ({ commission, nom }) => {
      const id = commission ?? ESPACE_COMMUN;
      const lus =
        id === espace
          ? dossiers
          : exigerResultat(await arborescenceDossiers({ espace: id })).dossiers;
      return { id, nom, dossiers: lus };
    }),
  );
  return destinations(arbres, { espace, dossier });
}
