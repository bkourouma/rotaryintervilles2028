import type { Metadata } from "next";

import { CHAMP_RETOUR } from "@/components/admin/etatFormulaire";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { EtatVide } from "@/components/admin/EtatVide";
import { exigerCompte, exigerResultat } from "@/components/admin/garde";
import { Pagination } from "@/components/admin/Pagination";
import { FILTRES } from "@/components/admin/projet/notifications/affichage";
import { Liste } from "@/components/admin/projet/notifications/Liste";
import styles from "@/components/admin/projet/notifications/notifications.module.css";
import { Preferences } from "@/components/admin/projet/notifications/Preferences";
import { soumettreToutesLues } from "@/components/admin/projet/notifications/soumissions";
import { BandeauProjet } from "@/components/admin/projet/socle/BandeauProjet";
import { accorder } from "@/components/admin/projet/socle/formats";
import { construireLien, lireChoix, lirePage, type ParametresUrl } from "@/components/admin/url";
import { Capsule } from "@/components/ui/Capsule";
import { Titre } from "@/components/ui/Titre";
import {
  lirePreferencesNotifications,
  listerNotifications,
} from "@/server/projet/actions/notifications";

export const metadata: Metadata = { title: "Notifications" };

const CHEMIN = "/admin/notifications";

export default async function PageNotifications({
  searchParams,
}: {
  searchParams: Promise<ParametresUrl>;
}) {
  await exigerCompte();
  const parametres = await searchParams;
  const filtre = lireChoix(parametres, "filtre", FILTRES);
  const page = lirePage(parametres);
  const lien = (numero: number) => construireLien(CHEMIN, { filtre, page: numero });

  const [liste, preferences] = await Promise.all([
    listerNotifications({ page, nonLuesSeulement: filtre === "non-lues" }),
    lirePreferencesNotifications(),
  ]);
  const { notifications, total, nonLues, parPage } = exigerResultat(liste);
  const { rappelsCourriel } = exigerResultat(preferences);
  const pages = Math.max(1, Math.ceil(total / parPage));
  const retour = lien(page);

  return (
    <>
      <EnTetePage
        titre="Notifications"
        description={nonLues > 0 ? `${accorder(nonLues, "non lue")}.` : "Tout est lu."}
        parent={{ href: "/admin/projet", libelle: "Projet" }}
      />
      <BandeauProjet />
      <div className={styles.page}>
        <section aria-labelledby="titre-liste" className={styles.section}>
          <h2 id="titre-liste" className="lecteur-seul">
            Vos notifications
          </h2>
          <nav aria-label="Filtrer les notifications" className={styles.rangee}>
            <Capsule
              href={CHEMIN}
              couleur={filtre ? "lilas" : "jaune"}
              taille="s"
              icone="point"
              actif={!filtre}
              aria-current={filtre ? undefined : "page"}
            >
              Toutes
            </Capsule>
            <Capsule
              href={construireLien(CHEMIN, { filtre: "non-lues" })}
              couleur={filtre ? "jaune" : "lilas"}
              taille="s"
              icone="point"
              actif={filtre === "non-lues"}
              aria-current={filtre ? "page" : undefined}
            >
              Non lues
            </Capsule>
          </nav>
          {nonLues > 0 ? (
            <form action={soumettreToutesLues}>
              <input type="hidden" name={CHAMP_RETOUR} value={retour} />
              <Capsule type="submit" couleur="terre" taille="s" icone="coche">
                Tout marquer comme lu
              </Capsule>
            </form>
          ) : null}
          {notifications.length > 0 ? (
            <Liste notifications={notifications} retour={retour} />
          ) : total > 0 ? (
            <EtatVide
              titre="Cette page est vide"
              actions={<Capsule href={lien(1)}>Revenir à la première page</Capsule>}
            >
              Les notifications ont changé depuis votre dernière visite.
            </EtatVide>
          ) : filtre ? (
            <EtatVide
              titre="Rien à lire"
              actions={<Capsule href={CHEMIN}>Voir toutes les notifications</Capsule>}
            >
              Vous êtes à jour.
            </EtatVide>
          ) : (
            <EtatVide
              titre="Aucune notification"
              actions={<Capsule href="/admin/projet">Voir mes activités</Capsule>}
            >
              Vous serez prévenu ici quand une activité vous sera confiée, qu’une échéance
              approchera ou qu’un compte rendu sera publié.
            </EtatVide>
          )}
          <Pagination page={page} pages={pages} lien={lien} />
        </section>

        <section aria-labelledby="titre-preferences" className={styles.section}>
          <Titre niveau={2} taille="m" id="titre-preferences">
            Préférences de rappel
          </Titre>
          <p>
            Un seul réglage couvre tous les e-mails&nbsp;: activité qui vous est attribuée, échéance
            dans 7&nbsp;jours, échéance la veille et récapitulatif hebdomadaire des retards. Ils ne
            se règlent pas encore séparément.
          </p>
          <p>Les notifications de cette page sont toujours créées.</p>
          <Preferences actif={rappelsCourriel} retour={retour} />
        </section>
      </div>
    </>
  );
}
