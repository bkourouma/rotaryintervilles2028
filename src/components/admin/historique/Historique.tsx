import { espacer } from "@/components/ui/Texte.typo";

import { Horodatage } from "../Valeurs";
import styles from "./Historique.module.css";
import { detailLisible, libelleAction, nomActeur, type Reperes } from "./traduction";

export interface LigneJournal {
  id: string;
  acteur: string;
  acteurNom: string | null;
  action: string;
  details: string | null;
  createdAt: Date;
}

/** Qui a fait quoi, quand, du plus ancien au plus récent. */
export function Historique({
  creeLe,
  journal,
  reperes,
}: {
  /** Le journal ne note pas l'enregistrement : la date de l'inscription ouvre la liste. */
  creeLe: Date;
  journal: readonly LigneJournal[];
  reperes: Reperes;
}) {
  return (
    <ol role="list" className={styles.historique}>
      <li>
        <p className={styles.action}>Inscription enregistrée</p>
        <p>
          Payeur, le <Horodatage date={creeLe} />
        </p>
      </li>
      {journal.map((ligne) => {
        const detail = detailLisible(ligne.action, ligne.details, reperes);
        return (
          <li key={ligne.id}>
            <p className={styles.action}>{libelleAction(ligne.action)}</p>
            <p>
              {nomActeur(ligne)}, le <Horodatage date={ligne.createdAt} />
            </p>
            {detail ? <p className={styles.detail}>{espacer(detail)}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
