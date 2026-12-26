import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment } from "react";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { lireActiviteRecente } from "@/components/admin/projet/bord/activiteRecente";
import {
  grouperParPeriode,
  mesCommissions,
  resumeIndicateurs,
  retardsEtBlocages,
  texteCompteARebours,
} from "@/components/admin/projet/bord/affichage";
import { Avancement } from "@/components/admin/projet/bord/Avancement";
import styles from "@/components/admin/projet/bord/bord.module.css";
import { LienListe } from "@/components/admin/projet/bord/LienListe";
import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { lienActivite, ListeActivites } from "@/components/admin/projet/socle/CarteActivite";
import { ChangerStatut } from "@/components/admin/projet/socle/ChangerStatut";
import { profilDeLaPage, statutsPermis } from "@/components/admin/projet/socle/droits";
import { accorder, formatDateHeure } from "@/components/admin/projet/socle/formats";
import { MarqueRetard, MarqueStatutActivite } from "@/components/admin/projet/socle/Marques";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { espacer } from "@/components/ui/Texte.typo";
import { aujourdhui } from "@/server/projet/dates";
import { lireMesActivites, lireTableauDeBord } from "@/server/projet/actions/lectures";
import { compterNotificationsNonLues } from "@/server/projet/actions/notifications";

export const metadata: Metadata = { title: "Projet" };

const CHEMIN = "/admin/projet";
const RETARDS_AFFICHES = 8;
/** « Mes activités » : au-delà, le reste se lit dans la liste des activités. */
const ACTIVITES_PAR_PERIODE = 10;

export default async function PageProjet() {
  await exigerCompte();
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const [miennes, tableau, notifications, recentes] = await Promise.all([
    lireMesActivites(),
    lireTableauDeBord(),
    compterNotificationsNonLues(),
    lireActiviteRecente(profil),
  ]);
  const { activites } = exigerResultat(miennes);
  const { compteARebours, global, poles, activitesEnRetard, activitesBloquees, prochainsJalons } =
    exigerResultat(tableau);
  const { nonLues } = exigerResultat(notifications);

  const jour = aujourdhui();
  const groupes = grouperParPeriode(activites, jour);
  const commissions = mesCommissions(poles, profil.appartenances);
  const miens = new Set(commissions.map((c) => c.commission));
  const signalees = retardsEtBlocages(activitesEnRetard, activitesBloquees);
  const retardsMasques = global.enRetard - activitesEnRetard.length;

  return (
    <>
      <EnTetePage titre="Projet" description={texteCompteARebours(compteARebours)}>
        <Capsule href="/admin/notifications" couleur={nonLues > 0 ? "jaune" : "lilas"} taille="s">
          {nonLues > 0
            ? `Notifications\u00A0: ${accorder(nonLues, "non lue")}`
            : "Notifications\u00A0: tout est lu"}
        </Capsule>
      </EnTetePage>
      <BandeauResultat />

      <div className={styles.page}>
        <section aria-labelledby="titre-miennes" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-miennes">
            Mes activités
          </Titre>
          {groupes.length === 0 ? (
            <EtatVide
              titre="Rien ne vous est confié pour l’instant"
              actions={<Capsule href="/admin/projet/commissions">Voir les commissions</Capsule>}
            >
              Les activités qui vous sont attribuées paraîtront ici. Pour en prendre une, demandez
              au responsable de votre commission.
            </EtatVide>
          ) : (
            groupes.map((groupe) => (
              <section
                key={groupe.periode}
                aria-labelledby={`periode-${groupe.periode}`}
                className={styles.section}
              >
                <Titre niveau={3} taille="s" id={`periode-${groupe.periode}`}>
                  {groupe.libelle} ({groupe.activites.length})
                </Titre>
                <ListeActivites
                  activites={groupe.activites.slice(0, ACTIVITES_PAR_PERIODE)}
                  jour={jour}
                  niveau={4}
                  actions={(activite) => (
                    <ChangerStatut
                      activite={{
                        id: activite.id,
                        titre: activite.titre,
                        statut: activite.statut,
                      }}
                      permis={statutsPermis(profil, activite)}
                      retour={CHEMIN}
                    />
                  )}
                />
                {groupe.activites.length > ACTIVITES_PAR_PERIODE ? (
                  <LienListe
                    champs={{ responsableId: profil.id, periode: groupe.periode }}
                    precision={`de mes activités, période ${groupe.libelle}`}
                  >
                    Tout voir ({ACTIVITES_PAR_PERIODE}&nbsp;sur&nbsp;{groupe.activites.length})
                  </LienListe>
                ) : null}
              </section>
            ))
          )}
        </section>

        {commissions.length > 0 ? (
          <section aria-labelledby="titre-commissions" className={styles.section}>
            <Titre niveau={2} taille="m" id="titre-commissions">
              {commissions.length > 1 ? "Vos commissions" : "Votre commission"}
            </Titre>
            <ul className={`${styles.liste} ${styles.fiches}`}>
              {commissions.map((c) => (
                <li key={c.commission} className={styles.fiche}>
                  <Titre niveau={3} taille="s">
                    <Link
                      href={`/admin/projet/commissions/${c.commission}`}
                      prefetch={false}
                      className={styles.lien}
                    >
                      {c.nom}
                    </Link>
                  </Titre>
                  <p>
                    {c.role === "RESPONSABLE"
                      ? "Vous en êtes responsable."
                      : "Vous en êtes membre."}
                  </p>
                  <Avancement valeur={c.avancement} libelle={`de la commission ${c.nom}`} />
                  <p>{resumeIndicateurs(c)}</p>
                  {c.enRetard > 0 ? (
                    <LienListe
                      champs={{ commission: c.commission, enRetard: "on" }}
                      precision={`de la commission ${c.nom}`}
                    >
                      Voir les retards
                    </LienListe>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="titre-retards" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-retards">
            Retards et blocages
          </Titre>
          <p>
            Sur l’ensemble du projet&nbsp;: {global.enRetard}&nbsp;en retard,{" "}
            {accorder(global.bloquees, "bloquée")}.
            {retardsMasques > 0
              ? ` Le détail de ${accorder(retardsMasques, "retard")} est réservé aux commissions concernées.`
              : ""}
          </p>
          {signalees.length === 0 ? (
            <p>Aucun retard ni blocage dans les activités que vous voyez.</p>
          ) : (
            <ul className={styles.liste}>
              {signalees.slice(0, RETARDS_AFFICHES).map((a) => (
                <li key={a.id} className={styles.ligne}>
                  <Link href={lienActivite(a.id)} prefetch={false} className={styles.lien}>
                    {a.titre}
                  </Link>
                  <p>
                    {a.nomCommission}
                    {a.responsable ? `, ${a.responsable.nom}` : ", sans responsable"}
                  </p>
                  <div className={styles.rangee}>
                    {a.enRetard ? <MarqueRetard echeance={a.echeance} jour={jour} /> : null}
                    {a.statut === "BLOQUEE" ? <MarqueStatutActivite statut={a.statut} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {activitesEnRetard.length > 0 ? (
            <LienListe champs={{ enRetard: "on" }}>Voir toutes les activités en retard</LienListe>
          ) : null}
        </section>

        <section aria-labelledby="titre-ensemble" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-ensemble">
            Avancement d’ensemble
          </Titre>
          <Avancement valeur={global.avancement} libelle="de l’ensemble du projet" />
          <p>{resumeIndicateurs(global)}</p>
          <ul className={`${styles.liste} ${styles.fiches}`}>
            {poles.map((pole) => {
              const actives = pole.commissions.filter((c) => c.total > 0);
              const sansActivite = pole.commissions.filter((c) => c.total === 0);
              const nom = (c: (typeof pole.commissions)[number]) => (
                <Link
                  href={`/admin/projet/commissions/${c.commission}`}
                  prefetch={false}
                  className={styles.lien}
                >
                  {c.nom}
                  {miens.has(c.commission) ? " (la vôtre)" : ""}
                </Link>
              );
              return (
                <li key={pole.pole} className={styles.fiche}>
                  <Titre niveau={3} taille="s">
                    {pole.nom}
                  </Titre>
                  <Avancement valeur={pole.avancement} libelle={`du pôle ${pole.nom}`} />
                  {actives.length > 0 ? (
                    <ul className={styles.liste}>
                      {actives.map((c) => (
                        <li key={c.commission} className={styles.ligne}>
                          {nom(c)}
                          <Avancement valeur={c.avancement} libelle={`de la commission ${c.nom}`} />
                          <p>{resumeIndicateurs(c)}</p>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {sansActivite.length > 0 ? (
                    <div className={styles.rangee}>
                      <p>Sans activité&nbsp;:</p>
                      {sansActivite.map((c) => (
                        <Fragment key={c.commission}>{nom(c)}</Fragment>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>

        <div className={styles.duo}>
          <section aria-labelledby="titre-jalons" className={styles.section}>
            <Titre niveau={2} taille="m" id="titre-jalons">
              Prochains jalons
            </Titre>
            {prochainsJalons.length === 0 ? (
              <p>Aucun jalon daté à venir.</p>
            ) : (
              <ul className={styles.liste}>
                {prochainsJalons.map((jalon) => (
                  <li key={jalon.id} className={styles.ligne}>
                    <p>{jalon.titre}</p>
                    <p>
                      {jalon.libelleEcheance}, {jalon.nomCommission}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <Capsule href="/admin/projet/jalons" couleur="lilas" taille="s">
                Voir la feuille de route
              </Capsule>
            </div>
          </section>

          <section aria-labelledby="titre-recent" className={styles.section}>
            <Titre niveau={2} taille="m" id="titre-recent">
              Activité récente
            </Titre>
            {recentes.length === 0 ? (
              <p>Les changements apportés aux activités que vous voyez paraîtront ici.</p>
            ) : (
              <ul className={styles.liste}>
                {recentes.map((entree) => (
                  <li key={entree.id} className={styles.ligne}>
                    <Link
                      href={lienActivite(entree.activiteId)}
                      prefetch={false}
                      className={styles.lien}
                    >
                      {espacer(entree.phrase)}
                    </Link>
                    <p>
                      <time dateTime={entree.le.toISOString()}>{formatDateHeure(entree.le)}</time>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
