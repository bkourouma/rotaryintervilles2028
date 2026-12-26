import Link from "next/link";

import type { VueReunion } from "@/server/projet/lectures/calendrier";
import type { VueJalon } from "@/server/projet/lectures/vues";

import { MarqueStatutCompteRendu, MarqueStatutJalon } from "../socle/Marques";
import styles from "./Calendrier.module.css";

export const LIEN_JALONS = "/admin/projet/jalons";
export const lienReunion = (id: string) => `/admin/projet/reunions/${encodeURIComponent(id)}`;

/** `titreSeul` : dans une liste qui s’annonce déjà comme celle des jalons. */
export function LigneJalon({ jalon, titreSeul }: { jalon: VueJalon; titreSeul?: boolean }) {
  return (
    <li className={styles.ligne}>
      <Link href={LIEN_JALONS} prefetch={false}>
        {titreSeul ? null : "Jalon\u00A0: "}
        {jalon.titre}
      </Link>
      <span>{jalon.nomCommission}</span>
      <MarqueStatutJalon statut={jalon.statut} depasse={jalon.depasse} />
    </li>
  );
}

export function LigneReunion({ reunion }: { reunion: VueReunion }) {
  return (
    <li className={styles.ligne}>
      <Link href={lienReunion(reunion.id)} prefetch={false}>
        Réunion&nbsp;: {reunion.titre}
      </Link>
      <span>
        {reunion.nomCommission}
        {reunion.lieu ? `, ${reunion.lieu}` : null}
      </span>
      <MarqueStatutCompteRendu statut={reunion.statut} />
    </li>
  );
}
