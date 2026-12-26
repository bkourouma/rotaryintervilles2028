import { formatDateHeure } from "@/components/admin/format";
import { typographier } from "@/components/ui/Texte.typo";
import { evenement } from "@/content/evenement";

import styles from "./Impression.module.css";

export { BoutonImprimer } from "./BoutonImprimer";

/**
 * En-tête du papier : événement, titre, précision, date d’édition. Invisible à l’écran, où
 * `EnTetePage` porte le `<h1>` ; à l’impression, il le remplace. La date est celle de la
 * lecture des chiffres, pas celle du clic sur « Imprimer ».
 */
export function EnTeteImpression({ titre, detail }: { titre: string; detail: string }) {
  const edition = new Date();
  return (
    <div className={styles.enTete}>
      <p>{typographier(evenement.nom)}</p>
      <p className={styles.titre}>{typographier(titre)}</p>
      <p>{typographier(detail)}</p>
      <p>
        Édité le <time dateTime={edition.toISOString()}>{formatDateHeure(edition)}</time>
      </p>
    </div>
  );
}
