import Link from "next/link";

import { Capsule } from "@/components/ui/Capsule";
import { espacer } from "@/components/ui/Texte.typo";
import type { PaiementAVerifier } from "@/server/admin/paiements";

import { accorder } from "../format";
import { Montant } from "../Valeurs";
import { formatAnciennete, sommeAVerifier } from "./calculs";
import styles from "./TableauDeBord.module.css";

const MONTRES = 3;

/** Les paiements qui attendent une décision, du plus ancien au plus récent. */
export function ActionDuJour({
  paiements,
  maintenant,
}: {
  paiements: readonly PaiementAVerifier[];
  maintenant: Date;
}) {
  if (paiements.length === 0) {
    return (
      <section className={styles.calme} aria-labelledby="action-du-jour">
        <h2 id="action-du-jour" className={styles.titre}>
          Aucun paiement à vérifier
        </h2>
        <p>Rien n’attend votre décision pour le moment.</p>
      </section>
    );
  }

  const reste = paiements.length - MONTRES;
  return (
    <section className={styles.action} aria-labelledby="action-du-jour">
      <div className={styles.resume}>
        <h2 id="action-du-jour" className={styles.titreAction}>
          {accorder(paiements.length, "paiement à vérifier", "paiements à vérifier")}
        </h2>
        <p>
          <Montant valeur={sommeAVerifier(paiements)} /> en attente de décision
        </p>
        <Capsule href="/admin/paiements" couleur="eau">
          Vérifier
        </Capsule>
      </div>
      <div className={styles.anciens}>
        <ol role="list" aria-label="Les plus anciens">
          {paiements.slice(0, MONTRES).map((paiement) => (
            <li key={paiement.id}>
              <span className={styles.paire}>
                <Link href={`/admin/paiements#paiement-${paiement.id}`} className={styles.nom}>
                  {paiement.cible?.libelle ?? "Inscription introuvable"}
                </Link>
                <span className={styles.combien}>
                  <Montant valeur={paiement.montantRecuFcfa ?? paiement.montantFcfa} />
                </span>
              </span>
              <span className={`${styles.paire} ${styles.note}`}>
                <span>{paiement.cible?.reference}</span>
                <span className={styles.combien}>
                  {formatAnciennete(paiement.createdAt, maintenant)}
                </span>
              </span>
            </li>
          ))}
        </ol>
        {reste > 0 ? (
          <p>
            {espacer(
              `Et ${accorder(reste, "autre paiement plus récent", "autres paiements plus récents")}.`,
            )}
          </p>
        ) : null}
      </div>
    </section>
  );
}
