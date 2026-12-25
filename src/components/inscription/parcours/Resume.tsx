import { typographier } from "@/components/ui/Texte.typo";
import { evenement } from "@/content/evenement";
import { formatFCFA } from "@/lib/format";

import { totalAffiche, type Saisie } from "./etat";
import { compterFormules } from "./presentation";
import styles from "./Resume.module.css";

/** Sur grand écran, l’inscription en cours reste sous les yeux à côté des champs. */
export function Resume({ saisie }: { saisie: Saisie }) {
  const comptes = compterFormules(saisie);
  const groupe = saisie.type === "GROUPE";
  return (
    <aside className={styles.resume} aria-label="Votre inscription en cours">
      <p className={styles.lieu}>
        {evenement.ville}, {evenement.periode.toLowerCase()}
      </p>
      <p>{typographier(evenement.duree)}</p>
      {saisie.type ? (
        <p>{groupe ? `Groupe de ${saisie.participants.length} personnes` : "Une personne"}</p>
      ) : null}
      {comptes.length ? (
        <>
          <ul role="list" className={styles.formules}>
            {comptes.map(({ code, libelle, nombre }) => (
              <li key={code}>{groupe ? `${nombre} × ${libelle}` : libelle}</li>
            ))}
          </ul>
          <Total saisie={saisie} className={styles.total} />
        </>
      ) : null}
    </aside>
  );
}

/** Total indicatif, annoncé quand il change ; celui du serveur le remplace au paiement. */
export function Total({ saisie, className }: { saisie: Saisie; className?: string }) {
  return (
    <p role="status" className={className}>
      <span>Total </span>
      <span>{typographier(formatFCFA(totalAffiche(saisie)))}</span>
    </p>
  );
}
