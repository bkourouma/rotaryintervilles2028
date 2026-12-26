import type { ReactNode } from "react";

import { Bandeau } from "@/components/ui/Bandeau";
import { Capsule } from "@/components/ui/Capsule";

import { EnTetePage } from "../../EnTetePage";
import { EtatVide } from "../../EtatVide";
import { BandeauResultat } from "../../BandeauResultat";
import styles from "./CadreActivites.module.css";
import type { EcranActivites } from "./donnees";
import { compterFiltres } from "./filtres";
import { BarreFiltres, EffacerFiltres } from "./BarreFiltres";
import { Segments } from "./Segments";
import { CHEMINS_VUE, LIBELLES_VUE, NOUVELLE_ACTIVITE, type Vue, VUES } from "./vues";

interface PropsCadreActivites {
  vue: Vue;
  titre: string;
  description?: string;
  ecran: EcranActivites;
  /** Adresse de cette vue, paramètres compris. */
  retour: string;
  /** Réglage propre à la vue, à droite du choix de vue sur grand écran. */
  reglage?: ReactNode;
  children: ReactNode;
}

/** En-tête, annonce, choix de vue et filtres : identiques dans les trois vues. */
export function CadreActivites({
  vue,
  titre,
  description,
  ecran,
  retour,
  reglage,
  children,
}: PropsCadreActivites) {
  const { activites, filtres, commissions, personnes, profil, visibles, peutCreer } = ecran;
  return (
    <>
      <EnTetePage titre={titre} description={description}>
        {peutCreer ? <Capsule href={NOUVELLE_ACTIVITE}>Nouvelle activité</Capsule> : null}
      </EnTetePage>
      <BandeauResultat />
      <div className={styles.outils}>
        <Segments
          nom="Vues des activités"
          courant={vue}
          segments={VUES.map((cle) => ({
            cle,
            libelle: LIBELLES_VUE[cle],
            href: CHEMINS_VUE[cle],
          }))}
        />
        {visibles > 0 || compterFiltres(filtres) > 0 ? (
          <BarreFiltres
            filtres={filtres}
            commissions={commissions}
            personnes={personnes}
            moi={profil.id}
            retour={retour}
            effacer={vue === "calendrier" || activites.length > 0}
          />
        ) : null}
        {reglage}
      </div>
      {ecran.plafondAtteint ? (
        <Bandeau type="information" titre="Liste incomplète">
          Il y a trop d’activités pour les afficher toutes&nbsp;: seules les plus urgentes sont
          lues. Ajoutez un filtre ou un mot recherché pour retrouver les autres.
        </Bandeau>
      ) : null}
      {children}
    </>
  );
}

/** Rien à montrer : la raison, et la première chose à faire. */
export function ActivitesVides({
  ecran: { filtres, commissions, peutCreer },
  retour,
}: Pick<PropsCadreActivites, "ecran" | "retour">) {
  if (compterFiltres(filtres) > 0) {
    return (
      <EtatVide
        titre="Aucune activité ne correspond"
        actions={<EffacerFiltres retour={retour} />}
      >
        Retirez un filtre, ou effacez-les tous pour revoir toutes vos activités.
      </EtatVide>
    );
  }
  if (commissions.length === 0) {
    return (
      <EtatVide
        titre="Vous n’avez pas encore de commission"
        actions={<Capsule href="/admin/projet/commissions">Voir les commissions</Capsule>}
      >
        Les activités se voient par commission. Demandez à un administrateur du comité de vous
        ajouter à la vôtre.
      </EtatVide>
    );
  }
  return (
    <EtatVide
      titre="Aucune activité pour l’instant"
      actions={
        peutCreer ? (
          <Capsule href={NOUVELLE_ACTIVITE}>Créer la première activité</Capsule>
        ) : (
          <Capsule href="/admin/projet">Revenir au projet</Capsule>
        )
      }
    >
      {peutCreer
        ? "Notez ce qu’il y a à faire, qui s’en charge et pour quand : l’activité apparaîtra ici."
        : "Le responsable de votre commission crée les activités. Elles apparaîtront ici."}
    </EtatVide>
  );
}
