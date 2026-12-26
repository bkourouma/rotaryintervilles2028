import { Horodatage, LienCourriel, LienTelephone } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";

import styles from "./CarteMessage.module.css";
import { estLong, lienReponse } from "./reponse";

export interface PropsCarteMessage {
  /** Identifiant du message ou de la demande : l’article porte l’ancre `message-<cle>`. */
  cle: string;
  /** Objet prérempli de la réponse. */
  objet: string;
  /** Objet du message, ou nom de l’organisation pour un partenariat. */
  titre: string;
  expediteur: string;
  date: Date;
  email: string;
  telephone?: string | null;
  /** Partenariat seulement. */
  fonction?: string | null;
  /** Libellé du format d’intérêt, partenariat seulement. */
  interet?: string;
  /** Texte complet, tel qu’écrit par l’expéditeur : aucune mise en forme n’est appliquée. */
  texte: string;
}

/** Un message reçu : objet, expéditeur, coordonnées cliquables, puis le texte complet. */
export function CarteMessage({
  cle,
  objet,
  titre,
  expediteur,
  date,
  email,
  telephone,
  fonction,
  interet,
  texte,
}: PropsCarteMessage) {
  return (
    <article id={`message-${cle}`} className={styles.carte} aria-labelledby={`titre-${cle}`}>
      <header className={styles.tete}>
        <h2 id={`titre-${cle}`} className={styles.titre}>
          {titre}
        </h2>
        <p className={styles.expediteur}>{expediteur}</p>
        <p className={styles.date}>
          <Horodatage date={date} />
        </p>
      </header>

      <dl className={styles.coordonnees}>
        <div>
          <dt>E-mail</dt>
          <dd>
            <LienCourriel adresse={email} />
          </dd>
        </div>
        {telephone ? (
          <div>
            <dt>Téléphone</dt>
            <dd>
              <LienTelephone numero={telephone} />
            </dd>
          </div>
        ) : null}
        {fonction ? (
          <div>
            <dt>Fonction</dt>
            <dd>{fonction}</dd>
          </div>
        ) : null}
        {interet ? (
          <div>
            <dt>Format d’intérêt</dt>
            <dd>{interet}</dd>
          </div>
        ) : null}
      </dl>

      {estLong(texte) ? (
        <div className={styles.repli}>
          {/* Avant le texte dans le document, après lui à l’écran : le texte entier reste lu. */}
          <details className={styles.deplier}>
            <summary>
              <span className={styles.ferme}>Lire tout</span>
              <span className={styles.ouvert}>Réduire</span>
            </summary>
          </details>
          <p className={`${styles.texte} ${styles.replie}`}>{texte}</p>
        </div>
      ) : (
        <p className={styles.texte}>{texte}</p>
      )}

      <div className={styles.actions}>
        <Capsule href={lienReponse(email, objet)}>
          Répondre<span className="lecteur-seul"> à {expediteur}</span>
        </Capsule>
        {telephone ? (
          <Capsule href={`tel:${telephone}`} couleur="lilas">
            Appeler<span className="lecteur-seul"> {expediteur}</span>
          </Capsule>
        ) : null}
      </div>
    </article>
  );
}
