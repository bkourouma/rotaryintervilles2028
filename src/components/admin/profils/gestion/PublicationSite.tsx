// Masquage et ordre d’affichage d’un profil, sur sa page de correction.
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Titre } from "@/components/ui/Titre";
import type { FicheProfil } from "@/server/profils/lectures";

import { CHEMINS_PROFILS } from "../commun/chemins";
import { nomAffiche } from "../edition/affichage";
import { masquer, reafficher } from "./actions";
import { aUnProfil } from "./affichage";
import styles from "./Gestion.module.css";
import { OrdreAffichage } from "./OrdreAffichage";

export function PublicationSite({ fiche }: { fiche: FicheProfil }) {
  const communs = {
    retour: CHEMINS_PROFILS.corriger(fiche.compteId),
    champs: { compteId: fiche.compteId },
    precision: `: ${nomAffiche(fiche)}`,
  };
  return (
    <section aria-labelledby="titre-site" className={styles.partie}>
      <Titre niveau={2} taille="s" id="titre-site">
        Sur le site public
      </Titre>
      {aUnProfil(fiche) ? (
        <div className={styles.commandes}>
          {fiche.masque ? (
            <ConfirmationAction
              {...communs}
              ancre="reafficher-profil"
              libelle="Réafficher sur le site"
              action={reafficher}
              envoyer="Confirmer le réaffichage"
              enCours="Réaffichage…"
            >
              <p>
                {fiche.complet && fiche.actif
                  ? "Le profil redevient aussitôt public sur la page « Comité »."
                  : "Le masquage est levé. Le profil n’apparaîtra qu’une fois complet et le compte actif."}
              </p>
            </ConfirmationAction>
          ) : (
            <ConfirmationAction
              {...communs}
              ancre="masquer-profil"
              libelle="Masquer du site"
              couleurLibelle="lilas"
              action={masquer}
              envoyer="Confirmer le masquage"
              enCours="Masquage…"
              couleur="corail"
              icone="croix"
            >
              <p>
                Le profil disparaît de la page « Comité » et ne s’y affiche plus tant qu’il n’est
                pas réaffiché. Les copies de la photo déjà en cache peuvent rester 7 jours au plus.
                Il reste dans l’annuaire interne, et le membre peut toujours le modifier.
              </p>
            </ConfirmationAction>
          )}
        </div>
      ) : (
        <p>Ce compte n’a pas encore de profil : il n’y a rien à masquer.</p>
      )}
      <OrdreAffichage compteId={fiche.compteId} ordre={fiche.ordreAffichage} />
    </section>
  );
}
