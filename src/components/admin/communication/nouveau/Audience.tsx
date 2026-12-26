import { formatNombre } from "@/lib/format";
import type { ApercuAudience } from "@/server/communication/audiences/apercus";
import type { CanalMessage, CategorieMessage } from "@/server/communication/constantes";

import { phrasesEcarts } from "./affichage";
import styles from "./Nouveau.module.css";

interface PropsAudience {
  audience: ApercuAudience;
  canal: CanalMessage;
  categorie: CategorieMessage;
}

/** Retenus, écartés avec leurs motifs, et premiers noms : les nombres du moteur, tels quels. */
export function Audience({ audience, canal, categorie }: PropsAudience) {
  const { nombreDestinataires, nombreEcartes, ecartesParMotif, echantillon } = audience;
  const complete = echantillon.length === nombreDestinataires;
  return (
    <div className={styles.audience}>
      <p className={styles.nombre}>
        <strong>{formatNombre(nombreDestinataires)}</strong>{" "}
        {nombreDestinataires < 2 ? "destinataire" : "destinataires"}
      </p>
      {nombreEcartes > 0 ? (
        <div>
          <p>
            {formatNombre(nombreEcartes)}&nbsp;{nombreEcartes < 2 ? "écarté" : "écartés"}&nbsp;:
          </p>
          <ul className={styles.ecarts}>
            {phrasesEcarts(ecartesParMotif, canal).map((phrase) => (
              <li key={phrase}>{phrase}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p>Personne n’est écarté.</p>
      )}
      {ecartesParMotif.DOUBLON > 0 && categorie === "INFORMATION" ? (
        <p>
          L’accord est personnel&nbsp;: quand un contact est partagé, le message porte le nom d’une
          personne qui a donné le sien.
        </p>
      ) : null}
      {echantillon.length > 0 ? (
        <details className={styles.depliant}>
          <summary>
            {complete ? "Voir tous les noms" : `Voir les ${echantillon.length} premiers noms`}
          </summary>
          <ul className={styles.noms}>
            {echantillon.map(({ cle, nomAffiche }) => (
              <li key={cle}>{nomAffiche}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
