// Documents liés à une activité ou à une réunion. La liste vient de `documentsLies`, qui ne
// rend que les documents que le compte peut ouvrir.
import Link from "next/link";

import { lienFiche } from "@/components/admin/documents/fiche/affichage";

import styles from "./Fiche.module.css";

export function DocumentsLies({
  documents,
}: {
  documents: readonly { id: string; titre: string; espace: { nom: string } }[];
}) {
  return (
    <ul className={styles.liste}>
      {documents.map((document) => (
        <li key={document.id}>
          <Link href={lienFiche(document.id)} prefetch={false} className={styles.lien}>
            {document.titre}
          </Link>
          <p className={styles.trace}>{document.espace.nom}</p>
        </li>
      ))}
    </ul>
  );
}
