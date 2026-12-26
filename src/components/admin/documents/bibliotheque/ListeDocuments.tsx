import Link from "next/link";

import { formatDate } from "@/components/admin/format";
import {
  Marque,
  type SigneMarque,
  type TonMarque,
} from "@/components/admin/Statut";
import type { StatutDocument } from "@/server/documents/constantes";
import type { ResumeDocument } from "@/server/documents/lectures/vues";

import { formatTaille } from "../partage/fichiers";
import styles from "./Bibliotheque.module.css";

const STATUTS: Record<StatutDocument, { ton: TonMarque; signe: SigneMarque }> =
  {
    BROUILLON: { ton: "eau", signe: "horloge" },
    VALIDE: { ton: "terre", signe: "coche" },
    ARCHIVE: { ton: "barre", signe: "barre" },
  };

/** Une fiche par document ; toute la fiche mène à sa page. */
export function ListeDocuments({
  documents,
}: {
  documents: readonly ResumeDocument[];
}) {
  return (
    <ul className={styles.documents}>
      {documents.map((document) => {
        const version = document.versionCourante;
        return (
          <li key={document.id} className={styles.document}>
            <Link
              href={`/admin/documents/fiche/${document.id}`}
              className={styles.titre}
            >
              {document.titre}
            </Link>
            <p>
              {version
                ? `${version.libelleType}, ${formatTaille(version.tailleOctets)}`
                : "Aucun fichier"}
            </p>
            <p>
              {document.auteur.nom}, le{" "}
              <time dateTime={document.creeLe.toISOString()}>
                {formatDate(document.creeLe)}
              </time>
            </p>
            <p>{document.espace.nom}</p>
            <p>{`Visible\u00A0: ${document.libelleVisibilite.toLocaleLowerCase("fr")}`}</p>
            <p className={styles.statut}>
              <Marque {...STATUTS[document.statut]}>
                {document.libelleStatut}
              </Marque>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
