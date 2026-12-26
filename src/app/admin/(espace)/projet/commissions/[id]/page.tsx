import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { resumeIndicateurs } from "@/components/admin/projet/bord/affichage";
import { Avancement } from "@/components/admin/projet/bord/Avancement";
import styles from "@/components/admin/projet/bord/bord.module.css";
import { LienListe } from "@/components/admin/projet/bord/LienListe";
import { comptesAjoutables } from "@/components/admin/projet/commissions/affichage";
import { DepliantCompte } from "@/components/admin/projet/commissions/DepliantCompte";
import { Membres } from "@/components/admin/projet/commissions/Membres";
import { soumettreAjout } from "@/components/admin/projet/commissions/soumissions";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { ListeActivites } from "@/components/admin/projet/socle/CarteActivite";
import { profilDeLaPage } from "@/components/admin/projet/socle/droits";
import { Introuvable } from "@/components/admin/projet/socle/Etats";
import { accorder } from "@/components/admin/projet/socle/formats";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import { lireCommissions, listerComptesProjet } from "@/server/projet/actions/appartenances";
import { lireTableauCommission, lireTableauDeBord } from "@/server/projet/actions/lectures";
import { estClos } from "@/server/projet/constantes";
import { aujourdhui } from "@/server/projet/dates";
import { peutGererAppartenances, peutVoirActivite } from "@/server/projet/droits";
import { comparerUrgence } from "@/server/projet/lectures/vues";
import { estCommission, nomCommission } from "@/server/projet/referentiel";

const LISTE = "/admin/projet/commissions";
const ACTIVITES_AFFICHEES = 10;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: estCommission(id) ? nomCommission(id) : "Commission" };
}

export default async function PageCommission({ params }: Props) {
  await exigerCompte();
  const { id } = await params;
  const retourListe = { href: LISTE, libelle: "Revenir aux commissions" };
  if (!estCommission(id)) return <Introuvable retour={retourListe} />;
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const gestion = peutGererAppartenances(profil);
  const voitActivites = peutVoirActivite(profil, { commission: id });
  const [lues, tableau, activitesLues, comptesLus] = await Promise.all([
    lireCommissions(),
    lireTableauDeBord(),
    voitActivites ? lireTableauCommission(id) : null,
    gestion ? listerComptesProjet() : null,
  ]);
  const commission = exigerResultat(lues).commissions.find((c) => c.id === id);
  const pole = exigerResultat(tableau).poles.find((p) =>
    p.commissions.some((c) => c.commission === id),
  );
  const indicateurs = pole?.commissions.find((c) => c.commission === id);
  if (!commission || !pole || !indicateurs) return <Introuvable retour={retourListe} />;

  const activites = activitesLues ? exigerResultat(activitesLues) : null;
  const ouvertes = activites
    ? activites.colonnes
        .flatMap((c) => c.activites)
        .filter((a) => !estClos(a.statut))
        .sort(comparerUrgence)
    : [];
  const ajoutables = comptesLus ? comptesAjoutables(exigerResultat(comptesLus).comptes, id) : [];
  const { membres } = commission;
  const retour = `${LISTE}/${id}`;

  return (
    <>
      <EnTetePage
        titre={commission.nom}
        description={`Pôle ${pole.nom}.`}
        parent={{ href: LISTE, libelle: "Commissions" }}
      >
        {activites?.droits.creer ? (
          <Capsule href={`/admin/projet/activites/nouvelle?commission=${id}`} icone="point">
            Nouvelle activité
          </Capsule>
        ) : null}
      </EnTetePage>
      <BandeauProjet />

      <div className={styles.page}>
        <section aria-labelledby="titre-avancement" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-avancement">
            Avancement
          </Titre>
          <Avancement
            valeur={indicateurs.avancement}
            libelle={`de la commission ${commission.nom}`}
          />
          <p>{resumeIndicateurs(indicateurs)}</p>
        </section>

        <section aria-labelledby="titre-membres" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-membres">
            Membres{membres ? ` (${membres.length})` : ""}
          </Titre>
          {membres === null ? (
            <p>Les membres ne sont visibles que de la commission et des administrateurs.</p>
          ) : membres.length === 0 ? (
            <p>
              Cette commission n’a pas encore de membre.
              {gestion ? " Ajoutez-en un et désignez un responsable." : ""}
            </p>
          ) : (
            <Membres membres={membres} commission={id} gestion={gestion} retour={retour} />
          )}
          {ajoutables.length > 0 ? (
            <div className={styles.rangee}>
              <DepliantCompte
                key={membres?.length ?? 0}
                action={soumettreAjout}
                ancre="ajouter-membre"
                libelle="Ajouter un membre"
                retour={retour}
                champs={{ commission: id }}
                comptes={ajoutables.map((c) => ({ id: c.id, libelle: `${c.nom} (${c.email})` }))}
                avecRole
                envoyer="Ajouter à la commission"
                explication="Les droits dans la commission s’appliquent aussitôt."
              />
            </div>
          ) : null}
        </section>

        <section aria-labelledby="titre-activites" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-activites">
            Activités en cours
          </Titre>
          {!activites ? (
            <p>Les activités de cette commission sont réservées à ses membres.</p>
          ) : ouvertes.length === 0 ? (
            <EtatVide titre="Aucune activité en cours">
              {activites.droits.creer
                ? "Créez la première avec « Nouvelle activité »."
                : "Le responsable de la commission les crée."}
            </EtatVide>
          ) : (
            <>
              <ListeActivites
                activites={ouvertes.slice(0, ACTIVITES_AFFICHEES)}
                jour={aujourdhui()}
                masquerCommission
              />
              {ouvertes.length > ACTIVITES_AFFICHEES ? (
                <p>
                  {accorder(
                    ouvertes.length - ACTIVITES_AFFICHEES,
                    "autre activité",
                    "autres activités",
                  )}{" "}
                  dans la liste complète.
                </p>
              ) : null}
            </>
          )}
          {activites ? (
            <LienListe champs={{ commission: id }} precision={`de la commission ${commission.nom}`}>
              Voir toutes les activités
            </LienListe>
          ) : null}
        </section>
      </div>
    </>
  );
}
