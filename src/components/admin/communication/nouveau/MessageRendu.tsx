import type { RenduMessage } from "@/server/communication/modeles/rendu";

import { nomVariable } from "./message";
import styles from "./Nouveau.module.css";

/** Message tel qu’une personne réelle le recevrait. Texte brut : aucun HTML n’est interprété. */
export function MessageRendu({ nom, rendu }: { nom: string; rendu: RenduMessage }) {
  if (!rendu.ok) {
    return (
      <p>
        Ce message ne peut pas partir à {nom}&nbsp;: il lui manque «&nbsp;
        {rendu.manquantes.map(nomVariable).join(", ")}&nbsp;».
      </p>
    );
  }
  return (
    <figure className={styles.rendu}>
      <figcaption>Tel que {nom} le recevrait</figcaption>
      <div>
        {rendu.objet !== null ? <p className={styles.objet}>{rendu.objet}</p> : null}
        <p className={styles.texte}>{rendu.texte}</p>
      </div>
    </figure>
  );
}
