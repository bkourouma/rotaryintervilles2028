// Petites valeurs composées une seule fois : montant, date, référence, contacts.
import Link from "next/link";
import type { ReactNode } from "react";

import { espacer } from "@/components/ui/Texte.typo";
import { formatFCFA } from "@/lib/format";

import { formatDate, formatDateHeure, formatTelephone } from "./format";
import { lienInscription } from "./url";
import styles from "./Valeurs.module.css";

/** Montant en FCFA, insécable, chiffres tabulaires. */
export function Montant({ valeur }: { valeur: number }) {
  return <span className={styles.bloc}>{espacer(formatFCFA(valeur))}</span>;
}

/** Date en français, heure de Daloa. `sansHeure` pour les listes serrées. */
export function Horodatage({ date, sansHeure = false }: { date: Date; sansHeure?: boolean }) {
  return (
    <time dateTime={date.toISOString()}>{(sansHeure ? formatDate : formatDateHeure)(date)}</time>
  );
}

/** Lien vers la fiche du dossier (`DAL-…`) ou du club (`CLB-…`). */
export function LienReference({ reference }: { reference: string }) {
  return (
    <Link href={lienInscription(reference)} className={`${styles.bloc} ${styles.lien}`}>
      {reference}
    </Link>
  );
}

export function LienTelephone({ numero }: { numero: string }) {
  return (
    <a href={`tel:${numero}`} className={`${styles.bloc} ${styles.lien}`}>
      {formatTelephone(numero)}
    </a>
  );
}

export function LienCourriel({ adresse }: { adresse: string }) {
  return (
    <a href={`mailto:${encodeURIComponent(adresse).replace("%40", "@")}`} className={styles.lien}>
      {adresse}
    </a>
  );
}

/** Deux informations dans une cellule de liste : la principale, puis la seconde dessous. */
export function Double({ principal, second }: { principal: ReactNode; second: ReactNode }) {
  return (
    <span className={styles.double}>
      <span>{principal}</span>
      <span className={styles.second}>{second}</span>
    </span>
  );
}
