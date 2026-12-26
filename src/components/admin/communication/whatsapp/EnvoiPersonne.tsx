"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";

import { ConfirmationAction } from "../../ConfirmationAction";
import type { ActionFormulaire } from "../../etatFormulaire";
import { FormulaireAction } from "../../FormulaireAction";
import {
  dejaMontre,
  derniereOuverture,
  estPerime,
  noterOuverture,
  perimer,
  suivreOuverture,
  suivreRetour,
} from "./ouverture";
import styles from "./Whatsapp.module.css";

interface PropsEnvoiPersonne {
  campagneId: string;
  destinataireId: string;
  nom: string;
  /** Lien `wa.me` préparé par le serveur pour cette personne. */
  lien: string;
  preparation: number;
  suivante: string | null;
  /** Cette page, sur cette personne. */
  retour: string;
  marquer: ActionFormulaire;
  /** Absente pour un compte que le moteur refuserait. */
  signaler?: ActionFormulaire;
}

/**
 * Ouvrir WhatsApp, puis marquer. L’ouverture est un vrai lien, déjà prêt : aucun script entre
 * le doigt et WhatsApp, donc rien que le téléphone puisse bloquer. L’onglet du site reste
 * ouvert dessous.
 *
 * Au retour sur l’écran, la campagne a pu être annulée ou la personne se désabonner : le lien
 * perd son adresse jusqu’à ce que la page soit relue.
 */
export function EnvoiPersonne({
  campagneId,
  destinataireId,
  nom,
  lien,
  preparation,
  suivante,
  retour,
  marquer,
  signaler,
}: PropsEnvoiPersonne) {
  const router = useRouter();
  const ouvert =
    useSyncExternalStore(suivreOuverture, derniereOuverture, () => null) === destinataireId;

  const perime = useSyncExternalStore(
    suivreOuverture,
    () => estPerime(preparation),
    () => false,
  );
  const demandeLe = useRef(0);

  useEffect(() => {
    // Les événements d’un retour arrivent ensemble : une seule relecture.
    const relire = () => {
      perimer(preparation);
      if (!navigator.onLine || Date.now() - demandeLe.current < 1000) return;
      demandeLe.current = Date.now();
      router.refresh();
    };
    if (dejaMontre(preparation) || estPerime(preparation)) relire();
    return suivreRetour(() => perimer(preparation), relire, window, document);
  }, [preparation, router]);

  const formulaire = {
    action: marquer,
    retour,
    champs: { campagneId, destinataireId, ...(suivante && { suivante }) },
    enCours: "Enregistrement…",
  };

  return (
    <div className={styles.commandes}>
      <a
        href={perime ? undefined : lien}
        aria-disabled={perime || undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={perime ? undefined : () => noterOuverture(destinataireId)}
        className={[capsule.capsule, capsule[ouvert ? "lilas" : "jaune"], capsule.m, styles.ouvrir].join(
          " ",
        )}
      >
        <span className={capsule.libelle}>
          {perime ? "Vérification…" : ouvert ? "Rouvrir dans WhatsApp" : "Ouvrir dans WhatsApp"}
          <span className="lecteur-seul"> pour {nom} (nouvel onglet)</span>
        </span>
        <Pastille icone="fleche" />
      </a>
      {perime ? (
        <p role="status">
          Nous vérifions que ce message peut encore partir.{" "}
          <a href={retour} className={styles.lien}>
            Actualiser la page
          </a>
        </p>
      ) : null}
      <div className={styles.marquer}>
        {ouvert ? (
          <FormulaireAction {...formulaire} envoyer="Marquer comme envoyé">
            <p>
              Avez-vous appuyé sur « Envoyer » dans WhatsApp pour <b>{nom}</b>&nbsp;?
            </p>
          </FormulaireAction>
        ) : (
          <ConfirmationAction
            {...formulaire}
            ancre="marquer"
            groupe="suite-personne"
            libelle="Marquer comme envoyé"
            precision={`le message pour ${nom}`}
            couleurLibelle="lilas"
            envoyer="Oui, il est envoyé"
          >
            <p>
              Confirmez seulement si le message est bien parti de WhatsApp pour <b>{nom}</b>. Ce
              marquage ne s’annule pas.
            </p>
          </ConfirmationAction>
        )}
      </div>
      {signaler ? (
        <ConfirmationAction
          {...formulaire}
          action={signaler}
          ancre="injoignable"
          groupe="suite-personne"
          libelle="Numéro injoignable sur WhatsApp"
          precision={`pour ${nom}`}
          couleurLibelle="lilas"
          envoyer="Oui, il est injoignable"
        >
          <p>
            Confirmez seulement si WhatsApp ne trouve pas le numéro de <b>{nom}</b>. Cette personne
            sortira de la file, sans message. Ce signalement ne s’annule pas.
          </p>
        </ConfirmationAction>
      ) : null}
    </div>
  );
}
