import { Capsule } from "@/components/ui/Capsule";
import type { CompteVue } from "@/server/comptes";
import {
  LONGUEUR_MAX_MOT_DE_PASSE,
  LONGUEUR_MIN_MOT_DE_PASSE,
} from "@/server/validation/comptes";
import { LIBELLES_ROLE_COMITE } from "@/server/validation/constantes";
import { Texte } from "@/components/ui/Texte";

import { ConfirmationAction } from "../ConfirmationAction";
import { MON_COMPTE } from "../navigation";
import { Marque } from "../Statut";
import { Horodatage, LienCourriel } from "../Valeurs";
import styles from "./ListeComptes.module.css";
import {
  soumettreDesactivation,
  soumettreReactivation,
  soumettreReinitialisation,
} from "./soumissions";

interface PropsListeComptes {
  comptes: readonly CompteVue[];
  /** Identifiant du compte connecté : il n’agit pas sur lui-même ici. */
  moi: string;
  retour: string;
}

function Actions({ compte, retour }: { compte: CompteVue; retour: string }) {
  const commun = {
    retour,
    champs: { compteId: compte.id },
    groupe: "comptes",
    couleurLibelle: "lilas",
  } as const;
  const precision = `le compte de ${compte.nom}`;

  return (
    <>
      {compte.actif ? (
        <ConfirmationAction
          key="desactiver"
          {...commun}
          ancre={`desactiver-${compte.id}`}
          libelle="Désactiver"
          precision={precision}
          action={soumettreDesactivation}
          envoyer="Confirmer la désactivation"
          enCours="Désactivation…"
          couleur="corail"
          icone="croix"
        >
          <Texte>
            {compte.nom} ne pourra plus se connecter et ses sessions ouvertes seront coupées. Vous
            pourrez réactiver le compte.
          </Texte>
        </ConfirmationAction>
      ) : (
        <ConfirmationAction
          key="reactiver"
          {...commun}
          ancre={`reactiver-${compte.id}`}
          libelle="Réactiver"
          precision={precision}
          action={soumettreReactivation}
          envoyer="Confirmer la réactivation"
          enCours="Réactivation…"
        >
          <Texte>{compte.nom} pourra de nouveau se connecter avec son mot de passe.</Texte>
        </ConfirmationAction>
      )}
      <ConfirmationAction
        {...commun}
        ancre={`reinitialiser-${compte.id}`}
        libelle="Nouveau mot de passe"
        precision={`pour ${precision}`}
        action={soumettreReinitialisation}
        saisies={[
          {
            nom: "motDePasse",
            label: "Nouveau mot de passe",
            aide: `${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins. Notez-le : il ne sera plus affiché.`,
            type: "password",
            autoComplete: "new-password",
            minLength: LONGUEUR_MIN_MOT_DE_PASSE,
            maxLength: LONGUEUR_MAX_MOT_DE_PASSE,
            required: true,
          },
        ]}
        envoyer="Remplacer le mot de passe"
        enCours="Remplacement…"
      >
        <Texte>
          L’ancien mot de passe cessera de fonctionner et les sessions ouvertes seront coupées.
        </Texte>
      </ConfirmationAction>
    </>
  );
}

export function ListeComptes({ comptes, moi, retour }: PropsListeComptes) {
  return (
    <ul role="list" className={styles.comptes}>
      {comptes.map((compte) => (
        <li key={compte.id} className={styles.compte}>
          <div className={styles.identite}>
            <h3 className={styles.nom}>
              {compte.nom}
              {compte.id === moi ? " (vous)" : null}
            </h3>
            <LienCourriel adresse={compte.email} />
          </div>
          <div className={styles.etat}>
            <Marque ton={compte.actif ? "terre" : "barre"} signe={compte.actif ? "coche" : "barre"}>
              {compte.actif ? "Actif" : "Désactivé"}
            </Marque>
            <span>{LIBELLES_ROLE_COMITE[compte.role]}</span>
          </div>
          <p className={styles.connexion}>
            {compte.derniereConnexionLe ? (
              <>
                {"Dernière connexion\u00A0: "}
                <Horodatage date={compte.derniereConnexionLe} />
              </>
            ) : (
              "Jamais connecté"
            )}
          </p>
          <div className={styles.actions}>
            {compte.id === moi ? (
              <Capsule href={MON_COMPTE} couleur="lilas" taille="s">
                Mon compte
              </Capsule>
            ) : (
              <Actions compte={compte} retour={retour} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
