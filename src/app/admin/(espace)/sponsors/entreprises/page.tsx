import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { LienFichier } from "@/components/admin/finances/budget/LienFichier";
import { accorder, apostrophes } from "@/components/admin/format";
import { estAdministrateur, exigerResultat } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import { Marque } from "@/components/admin/Statut";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import {
  CHEMIN_ENTREPRISES,
  CHEMIN_IMPORT,
  CHEMIN_NOUVELLE_ENTREPRISE,
  lienEntreprise,
} from "@/components/admin/sponsors/chemins";
import {
  BarreEntreprises,
  VuesEntreprises,
} from "@/components/admin/sponsors/entreprises/BarreEntreprises";
import styles from "@/components/admin/sponsors/entreprises/Entreprises.module.css";
import { MarqueEtape } from "@/components/admin/sponsors/entreprises/MarqueEtape";
import { compterFiltres } from "@/components/admin/sponsors/entreprises/memoire";
import { filtresMemorises } from "@/components/admin/sponsors/entreprises/memorisation";
import { effacerFiltresEntreprises } from "@/components/admin/sponsors/entreprises/memoriser";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { construireLien, lirePage, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Tableau } from "@/components/ui/Tableau";
import {
  listerEntreprises,
  listerPorteursSponsoring,
} from "@/server/sponsors/actions/entreprises";
import {
  peutExporterSponsors,
  peutGererSponsors,
  peutImporterSponsors,
} from "@/server/sponsors/droits";
import { LIBELLES_FORMAT_INTERET } from "@/server/validation/constantes";

export const metadata: Metadata = { title: "Entreprises sponsors" };

const COLONNES = [
  { cle: "entreprise", titre: "Entreprise" },
  { cle: "contact", titre: "Contact principal" },
  { cle: "porteur", titre: "Porteur" },
  { cle: "format", titre: "Format" },
  { cle: "etape", titre: "Étape" },
];

export default async function PageEntreprises({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const { compte, profil, habilite } = await exigerAccesSponsoring();
  if (!habilite || !profil) return <ReserveSponsoring />;

  const page = lirePage(await searchParams);
  const filtres = await filtresMemorises(compte.acteur);
  const { elements, total, parPage } = exigerResultat(
    await listerEntreprises({ ...filtres, page }),
  );
  const { porteurs } = exigerResultat(await listerPorteursSponsoring());
  const filtre = compterFiltres(filtres) > 0;
  const gerer = peutGererSponsors(profil);
  const importer = peutImporterSponsors(profil);
  const exporter = peutExporterSponsors(profil);

  const creer = gerer ? (
    <Capsule href={CHEMIN_NOUVELLE_ENTREPRISE}>Ajouter une entreprise</Capsule>
  ) : null;
  const importation = importer ? (
    <Capsule href={CHEMIN_IMPORT} couleur="lilas">
      Importer un fichier
    </Capsule>
  ) : null;

  return (
    <>
      <EnTetePage
        titre="Entreprises"
        description={`${accorder(total, "entreprise", "entreprises")}${filtre ? " avec ces filtres" : ""}.`}
      />
      <SousNavigationSponsors courant="entreprises" administrateur={estAdministrateur(compte)} />
      <BandeauResultat />
      <div className={styles.page}>
        {total === 0 && !filtre ? (
          <EtatVide
            titre="Aucune entreprise"
            actions={
              <>
                {creer}
                {importation}
              </>
            }
          >
            Ajoutez la première entreprise à démarcher, ou importez une liste au format CSV.
          </EtatVide>
        ) : (
          <>
            {creer ? <div className={styles.commandes}>{creer}</div> : null}
            <VuesEntreprises courant="liste" />
            <BarreEntreprises vue="liste" filtres={filtres} porteurs={porteurs} />
            {total === 0 ? (
              <EtatVide
                titre="Aucune entreprise ne correspond"
                actions={
                  <form action={effacerFiltresEntreprises}>
                    <Capsule type="submit" couleur="lilas" icone="croix">
                      Voir toutes les entreprises
                    </Capsule>
                  </form>
                }
              >
                Élargissez la recherche ou retirez les filtres.
              </EtatVide>
            ) : elements.length === 0 ? (
              <EtatVide
                titre="Page vide"
                actions={<Capsule href={CHEMIN_ENTREPRISES}>Revenir au début</Capsule>}
              >
                La liste ne va pas jusqu’à cette page.
              </EtatVide>
            ) : (
              <Tableau
                legende="Entreprises, par nom"
                legendeMasquee
                colonnes={COLONNES}
                className={styles.liste}
                lignes={elements.map((e) => ({
                  cle: e.id,
                  cellules: {
                    entreprise: (
                      <span className={styles.double}>
                        <Link href={lienEntreprise(e.id)} className={styles.lien}>
                          {e.raisonSociale}
                        </Link>
                        {e.secteur ? <span className={styles.second}>{e.secteur}</span> : null}
                      </span>
                    ),
                    contact: e.contactPrincipal
                      ? [e.contactPrincipal.prenoms, e.contactPrincipal.nom]
                          .filter(Boolean)
                          .join(" ")
                      : "Aucun",
                    porteur: e.porteur
                      ? `${e.porteur.nom}${e.porteur.aAcces ? "" : " (sans accès)"}`
                      : "Aucun",
                    format: e.format ? apostrophes(LIBELLES_FORMAT_INTERET[e.format]) : "Non défini",
                    etape: (
                      <span className={styles.double}>
                        <MarqueEtape etape={e.etape} />
                        {e.relanceDue ? (
                          <Marque ton="corail" signe="attention">
                            Relance due
                          </Marque>
                        ) : null}
                      </span>
                    ),
                  },
                }))}
              />
            )}
            <Pagination
              page={page}
              pages={Math.ceil(total / parPage)}
              lien={(numero) => construireLien(CHEMIN_ENTREPRISES, { page: numero })}
            />
            {importation || (exporter && total > 0) ? (
              <>
                <div className={styles.commandes}>
                  {importation}
                  {!exporter || total === 0 ? null : filtre ? (
                    <>
                      <LienFichier href={`${CHEMIN_ENTREPRISES}/exporter`}>
                        Exporter cette sélection
                      </LienFichier>
                      <LienFichier href="/api/sponsors/export">Exporter tout</LienFichier>
                    </>
                  ) : (
                    <LienFichier href="/api/sponsors/export">Exporter en CSV</LienFichier>
                  )}
                </div>
                {exporter && total > 0 ? (
                  <p className={styles.note}>
                    Le fichier exporté contient les entreprises, un contact, l’étape, le porteur et
                    le format. Aucun montant.
                  </p>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
