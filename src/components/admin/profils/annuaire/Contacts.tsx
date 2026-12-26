import { Capsule } from "@/components/ui/Capsule";

import type { Coordonnee } from "./affichage";
import styles from "./Annuaire.module.css";

/** Appeler, écrire, WhatsApp. WhatsApp s’ouvre à part : l’annuaire reste en place. */
export function Contacts({ liste, nom }: { liste: readonly Coordonnee[]; nom: string }) {
  if (liste.length === 0) return null;
  return (
    <div className={styles.commandes}>
      {liste.map(({ moyen, action, href }) => (
        <Capsule
          key={moyen}
          href={href}
          couleur="lilas"
          taille="s"
          icone="point"
          {...(moyen === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : null)}
        >
          {action}
          <span className="lecteur-seul">
            {` : ${nom}${moyen === "whatsapp" ? " (nouvel onglet)" : ""}`}
          </span>
        </Capsule>
      ))}
    </div>
  );
}
