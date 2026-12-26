// Prévu, engagé, payé, reste et barre d’exécution d’un total, d’une commission ou d’une ligne.
import { Marque } from "@/components/admin/Statut";
import { Montant } from "@/components/admin/Valeurs";
import type { Synthese } from "@/server/projet/budget/synthese";

import { depassementFcfa, largeurBarre, libelleExecution, tauxExecution } from "./calculs";
import styles from "./Synthese.module.css";

export function SyntheseMontants({ montants }: { montants: Synthese }) {
  const depassement = depassementFcfa(montants);
  const chiffres = [
    { terme: "Prévu", valeur: montants.prevuFcfa },
    { terme: "Engagé", valeur: montants.engageFcfa },
    { terme: "Payé", valeur: montants.payeFcfa },
    { terme: "Reste", valeur: montants.resteFcfa },
  ];
  return (
    <div className={styles.synthese}>
      <dl className={styles.chiffres}>
        {chiffres.map(({ terme, valeur }) => (
          <div key={terme}>
            <dt>{terme}</dt>
            <dd>
              <Montant valeur={valeur} />
            </dd>
          </div>
        ))}
      </dl>
      <div
        className={styles.barre}
        data-depasse={depassement > 0 || undefined}
        aria-hidden="true"
      >
        <span style={{ width: `${largeurBarre(montants)}%` }} />
      </div>
      <div className={styles.lecture}>
        <span>
          {libelleExecution(montants)}
          {tauxExecution(montants) !== null ? <small> (payé sur prévu)</small> : null}
        </span>
        {depassement > 0 ? (
          <Marque ton="corail" signe="attention">
            Dépassement de <Montant valeur={depassement} />
          </Marque>
        ) : null}
      </div>
    </div>
  );
}
