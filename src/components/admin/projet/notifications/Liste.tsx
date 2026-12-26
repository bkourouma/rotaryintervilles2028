import Link from "next/link";

import { CHAMP_RETOUR } from "@/components/admin/etatFormulaire";
import { espacer } from "@/components/ui/Texte.typo";
import { apostrophes } from "@/components/admin/format";
import { Marque } from "@/components/admin/Statut";
import { Capsule } from "@/components/ui/Capsule";
import { LIBELLES_TYPE_NOTIFICATION } from "@/server/projet/constantes";
import type { NotificationLue } from "@/server/projet/notifications";

import { formatDateHeure } from "../socle/formats";
import { lienNotification } from "./affichage";
import styles from "./notifications.module.css";
import { soumettreLue } from "./soumissions";

export function Liste({
  notifications,
  retour,
}: {
  notifications: readonly NotificationLue[];
  retour: string;
}) {
  return (
    <ul className={styles.liste}>
      {notifications.map((n) => {
        const lien = lienNotification(n);
        const texte = espacer(apostrophes(n.texte));
        const titre = `notification-${n.id}`;
        return (
          <li key={n.id}>
            <article className={styles.fiche} data-lue={n.lue} aria-labelledby={titre}>
              <div className={styles.rangee}>
                <Marque ton={n.lue ? "eau" : "jaune"} signe={n.lue ? "coche" : "attention"}>
                  {n.lue ? "Lue" : "Non lue"}
                </Marque>
                <h3 id={titre}>{LIBELLES_TYPE_NOTIFICATION[n.type]}</h3>
              </div>
              <p>{texte}</p>
              <p>
                <time dateTime={n.creeeLe}>{formatDateHeure(new Date(n.creeeLe))}</time>
              </p>
              {n.depenseId ? <p>L’écran des dépenses n’est pas encore disponible.</p> : null}
              <div className={styles.rangee}>
                {lien ? (
                  <Link href={lien.href} prefetch={false} className={styles.lien}>
                    {lien.libelle}
                    <span className="lecteur-seul"> ({texte})</span>
                  </Link>
                ) : null}
                {n.lue ? null : (
                  <form action={soumettreLue}>
                    <input type="hidden" name={CHAMP_RETOUR} value={retour} />
                    <input type="hidden" name="id" value={n.id} />
                    <Capsule type="submit" couleur="lilas" taille="s" icone="coche">
                      Marquer comme lue
                      <span className="lecteur-seul"> : {texte}</span>
                    </Capsule>
                  </form>
                )}
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
