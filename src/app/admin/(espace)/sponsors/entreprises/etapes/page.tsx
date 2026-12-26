import type { Metadata } from "next";
import Link from "next/link";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { accorder } from "@/components/admin/format";
import { estAdministrateur, exigerResultat } from "@/components/admin/garde";
import { exigerAccesSponsoring, ReserveSponsoring } from "@/components/admin/sponsors/acces";
import {
  CHEMIN_ETAPES,
  CHEMIN_NOUVELLE_ENTREPRISE,
  lienEntreprise,
} from "@/components/admin/sponsors/chemins";
import {
  BarreEntreprises,
  VuesEntreprises,
} from "@/components/admin/sponsors/entreprises/BarreEntreprises";
import { ChangerEtape } from "@/components/admin/sponsors/entreprises/ChangerEtape";
import styles from "@/components/admin/sponsors/entreprises/Entreprises.module.css";
import {
  colonneOuverte,
  composerColonnes,
  PAR_COLONNE,
} from "@/components/admin/sponsors/entreprises/etapes";
import { compterFiltres, sansEtape } from "@/components/admin/sponsors/entreprises/memoire";
import { filtresMemorises } from "@/components/admin/sponsors/entreprises/memorisation";
import { voirEtapeEnListe } from "@/components/admin/sponsors/entreprises/memoriser";
import { SousNavigationSponsors } from "@/components/admin/sponsors/SousNavigation";
import { construireLien, lireChoix, type ParametresUrl } from "@/components/admin/url";
import { LienTelephone } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import {
  listerEntreprises,
  listerPorteursSponsoring,
} from "@/server/sponsors/actions/entreprises";
import { ETAPES_SPONSOR } from "@/server/sponsors/constantes";
import { peutGererSponsors } from "@/server/sponsors/droits";

export const metadata: Metadata = { title: "Démarchage par étape" };

export default async function PageEtapes({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  const { compte, profil, habilite } = await exigerAccesSponsoring();
  if (!habilite || !profil) return <ReserveSponsoring />;

  const demandee = lireChoix(await searchParams, "colonne", ETAPES_SPONSOR);
  const filtres = sansEtape(await filtresMemorises(compte.acteur));
  const pages = await Promise.all(
    ETAPES_SPONSOR.map(async (etape) =>
      exigerResultat(await listerEntreprises({ ...filtres, etape, parPage: PAR_COLONNE })),
    ),
  );
  const colonnes = composerColonnes(pages);
  const ouverte = colonneOuverte(colonnes, demandee);
  const total = colonnes.reduce((somme, colonne) => somme + colonne.total, 0);
  const { porteurs } = exigerResultat(await listerPorteursSponsoring());
  const filtre = compterFiltres(filtres) > 0;
  const gerer = peutGererSponsors(profil);
  const retour = construireLien(CHEMIN_ETAPES, { colonne: ouverte });

  return (
    <>
      <EnTetePage
        titre="Démarchage par étape"
        description={`${accorder(total, "entreprise", "entreprises")}${filtre ? " avec ces filtres" : ""}.`}
      />
      <SousNavigationSponsors courant="entreprises" administrateur={estAdministrateur(compte)} />
      <BandeauResultat />
      <div className={styles.page}>
        {gerer ? (
          <div className={styles.commandes}>
            <Capsule href={CHEMIN_NOUVELLE_ENTREPRISE}>Ajouter une entreprise</Capsule>
          </div>
        ) : null}
        <VuesEntreprises courant="etapes" />
        {total === 0 && !filtre ? (
          <EtatVide titre="Aucune entreprise">
            Les entreprises ajoutées apparaîtront ici, à l’étape « Identifié ».
          </EtatVide>
        ) : (
          <>
            <BarreEntreprises vue="etapes" filtres={filtres} porteurs={porteurs} />
            <nav aria-label="Étapes du démarchage" className={styles.choix}>
              <ul role="list">
                {colonnes.map(({ etape, libelle, total: nombre }) => (
                  <li key={etape}>
                    <Capsule
                      href={construireLien(CHEMIN_ETAPES, { colonne: etape })}
                      prefetch={false}
                      scroll={false}
                      couleur={etape === ouverte ? "jaune" : "lilas"}
                      taille="s"
                      icone="point"
                      actif={etape === ouverte}
                      aria-current={etape === ouverte ? "true" : undefined}
                    >
                      {libelle} {nombre}
                      <span className="lecteur-seul">
                        {" "}
                        {nombre < 2 ? "entreprise" : "entreprises"}
                      </span>
                    </Capsule>
                  </li>
                ))}
              </ul>
            </nav>
            <div className={styles.colonnes}>
              {colonnes.map(({ etape, libelle, total: nombre, entreprises }) => (
                <section
                  key={etape}
                  aria-labelledby={`etape-${etape}`}
                  className={styles.colonne}
                  data-ouverte={etape === ouverte || undefined}
                >
                  <div className={styles.tete}>
                    <Titre niveau={2} taille="s" id={`etape-${etape}`}>
                      {libelle}
                    </Titre>
                    <p>
                      {nombre}
                      <span className="lecteur-seul">
                        {" "}
                        {nombre < 2 ? "entreprise" : "entreprises"}
                      </span>
                    </p>
                  </div>
                  {nombre === 0 ? <p>Aucune entreprise à cette étape.</p> : null}
                  <ul role="list" className={styles.fiches}>
                    {entreprises.map((e) => (
                      <li key={e.id} className={styles.fiche}>
                        <h3>
                          <Link href={lienEntreprise(e.id)} className={styles.lien}>
                            {e.raisonSociale}
                          </Link>
                        </h3>
                        {e.secteur ? <p>{e.secteur}</p> : null}
                        <p className={styles.second}>
                          {e.porteur
                            ? `Suivie par ${e.porteur.nom}${e.porteur.aAcces ? "" : " (sans accès)"}`
                            : "Sans porteur"}
                        </p>
                        {e.contactPrincipal?.telephone ? (
                          <LienTelephone numero={e.contactPrincipal.telephone} />
                        ) : null}
                        {e.relanceDue ? <strong>Relance due</strong> : null}
                        {gerer ? (
                          <div className={styles.commandesFiche}>
                            <ChangerEtape
                              entrepriseId={e.id}
                              nom={e.raisonSociale}
                              etape={e.etape}
                              retour={retour}
                            />
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {nombre > entreprises.length ? (
                    <form action={voirEtapeEnListe} className={styles.fiches}>
                      <input type="hidden" name="etape" value={etape} />
                      <p>
                        {accorder(entreprises.length, "entreprise affichée", "entreprises affichées")}{" "}
                        sur {nombre}.
                      </p>
                      <div>
                        <Capsule type="submit" couleur="lilas" taille="s" icone="point">
                          Tout voir en liste
                        </Capsule>
                      </div>
                    </form>
                  ) : null}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
